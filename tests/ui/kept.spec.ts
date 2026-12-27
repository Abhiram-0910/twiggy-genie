import { type APIRequestContext, expect, type Page, test } from '@playwright/test';
import { catalog, buildBengaluruFiveResult, buildCartFromDish, buildOrderFromCart, buildPreviewFromCart, dishById, restaurantById, toDishCard, toRestaurantCard } from './fixtures';
import { recorded, replay, setup, stream } from './helpers';

// What the tests of the first pages covered and the new ones did not: voice, the parts of a chat answer, faults of a group.
test.use({ ...setup, viewport: { width: 1366, height: 768 } });
test.describe.configure({ mode: 'parallel' });

const dish = dishById('D0618');
const cart = buildCartFromDish(dish);
const sheet = (page: Page) => page.locator('.sheet');
const send = (page: Page) => page.locator('.say form button[type=submit]').click();
const words = (delta: string, id = 't') => [{ type: 'text-start', id }, { type: 'text-delta', id, delta }, { type: 'text-end', id }];
const receipt = (receipt_id: string, second = false) => {
  const made = buildPreviewFromCart(cart, second);
  return { type: 'data-receipt', data: { receipt_id, expires_at: made.expires_at, receipt: made.receipt } };
};
type Body = { id: string; message: string; receipt_id?: string; on_screen?: string; spoken?: boolean };

/** Answers the chat in turn and keeps what the page sent. */
async function chat(page: Page, ...answers: string[]) {
  const sent: Body[] = [];
  await page.route('**/api/chat', (route) => {
    sent.push(route.request().postDataJSON() as Body);
    return route.fulfill({ headers: { 'content-type': 'text/event-stream', 'x-vercel-ai-ui-message-stream': 'v1' }, body: answers[sent.length - 1] ?? stream() });
  });
  return sent;
}

/** A microphone that hears what the test says, and a voice that writes down what it reads. */
async function ears(page: Page) {
  await page.addInitScript(() => {
    const all = window as unknown as { mic: { lang: string }; hear: (text: string) => void; read: object[] };
    all.read = [];
    class Mic {
      lang = '';
      onresult: ((event: object) => void) | null = null;
      onend: (() => void) | null = null;
      start() {
        all.mic = this;
        all.hear = (transcript) => { this.onresult?.({ results: [[{ transcript }]] }); this.onend?.(); };
      }
      stop() {}
      abort() {}
    }
    class Utterance { lang = ''; constructor(public text: string) {} }
    Object.assign(window, { SpeechRecognition: Mic, webkitSpeechRecognition: Mic, SpeechSynthesisUtterance: Utterance });
    Object.defineProperty(window, 'speechSynthesis', { value: { cancel() {}, speak: ({ text, lang }: Utterance) => all.read.push({ text, lang }) } });
  });
  return {
    hear: (text: string) => page.evaluate((heard) => (window as unknown as { hear: (text: string) => void }).hear(heard), text),
    language: () => page.evaluate(() => (window as unknown as { mic: { lang: string } }).mic.lang),
    read: () => page.evaluate(() => (window as unknown as { read: object[] }).read),
  };
}

test('voice: three languages, marked as spoken, read aloud, and a Telugu yes goes to the server as spoken (D326)', async ({ page }) => {
  const { hear, language, read } = await ears(page);
  await replay(page);
  const says = 'ఇదిగో మీ బిల్లు.';
  const sent = await chat(page, stream({ type: 'data-cart', data: cart }, receipt('r1'), ...words(says)));
  await page.goto('/order');
  const pick = page.getByLabel('Language of your voice');
  await expect(pick.locator('option')).toHaveText(['English', 'Hindi', 'Telugu']);
  await pick.selectOption('te-IN');
  await page.getByRole('button', { name: 'Speak' }).click();
  expect(await language()).toBe('te-IN');
  await hear('కారంగా ఏదైనా');
  await expect(page.locator('textarea')).toHaveValue('కారంగా ఏదైనా');
  expect(sent).toHaveLength(0);
  await send(page);
  await expect(sheet(page).locator('.live.ready')).toBeEnabled();
  expect(sent[0]).toMatchObject({ message: 'కారంగా ఏదైనా', spoken: true });
  await page.getByRole('button', { name: 'Read it to me' }).click();
  expect(await read()).toEqual([{ text: says, lang: 'te-IN' }]);
  await page.getByRole('button', { name: 'Speak' }).click();
  await hear('అవును');
  await send(page);
  await expect.poll(() => sent.length).toBe(2);
  expect(sent[1]).toMatchObject({ message: 'అవును', spoken: true });
});

test('voice: a browser that cannot listen shows no microphone, and typing works', async ({ page }) => {
  await page.addInitScript(() => Object.assign(window, { SpeechRecognition: undefined, webkitSpeechRecognition: undefined }));
  await replay(page);
  const sent = await chat(page, stream(...words('Here.')));
  await page.goto('/order');
  await page.locator('textarea').fill('a dosa');
  await expect(page.getByRole('button', { name: 'Speak' })).toHaveCount(0);
  await send(page);
  await expect(page.locator('.it')).toHaveText('Here.');
  expect(sent[0]).not.toHaveProperty('spoken');
});

test('voice: a spoken yes to a question is sent, and a late result does not fill the field', async ({ page }) => {
  const { hear } = await ears(page);
  await replay(page);
  const sent = await chat(page, stream(...words('Let me look.', 'a'), ...words('Shall I add it?', 'b')));
  await page.goto('/order');
  await page.getByRole('button', { name: 'Speak' }).click();
  await hear('yes');
  await send(page);
  await hear('yes');
  await expect(page.locator('.it')).toHaveText('Let me look.\nShall I add it?');
  await expect(page.locator('textarea')).toHaveValue('');
  expect(sent).toHaveLength(1);
  expect(sent[0]).toMatchObject({ message: 'yes', spoken: true });
});

test('a chat from the question to the delivered order: steps, both bills, and a status stream that connects again', async ({ page }) => {
  await replay(page);
  const order = buildOrderFromCart(cart);
  const step = (tool: string, says: string) => ({ type: 'data-step', id: tool, data: { tool, says, state: 'done', args: {}, added: [] } });
  const option = `Add ${dish.name}`;
  const sent = await chat(
    page,
    stream(step('search_restaurants', 'Searching: spice 3 or more'), { type: 'data-search', id: 's', data: buildBengaluruFiveResult() }, { type: 'data-question', id: 'q', data: { kind: 'clarify', question: 'Shall I add the first one?', options: [option] } }, ...words('Shall I add the first one?')),
    stream(step('add_to_cart', 'Adding it'), { type: 'data-cart', data: cart }, receipt('first', true), ...words('Here is your bill.')),
    stream({ type: 'data-question', id: 'q', data: { kind: 'second_yes', question: 'Once more?', options: [] } }, receipt('second', true), ...words('Nothing is ordered yet.')),
    stream({ type: 'data-cart', data: { restaurant: null, items: [], item_count: 0, total: 0 } }, { type: 'data-order', id: 'o', data: order }, ...words('Placed.')),
  );
  let connections = 0;
  await page.route(`**/api/orders/${order.order_id}/stream`, (route) => {
    connections += 1;
    const next = buildOrderFromCart(cart, connections === 1 ? 'ACCEPTED' : 'DELIVERED');
    return route.fulfill({ headers: { 'content-type': 'text/event-stream' }, body: `: alive\n\ndata: ${JSON.stringify(next)}\n\n` });
  });
  await page.goto('/order');
  await page.locator('textarea').fill('something spicy');
  await send(page);
  await page.locator('.trace').click();
  await expect(page.locator('.steps')).toContainText('Searching: spice 3 or more');
  await page.getByRole('button', { name: option }).click();
  await sheet(page).getByRole('button', { name: /^Yes, order for/ }).click();
  await sheet(page).getByRole('button', { name: 'Order anyway' }).click();
  await expect(sheet(page).locator('.word')).toHaveAttribute('aria-label', 'Delivered', { timeout: 8000 });
  expect(connections).toBe(2);
  expect(sent.map(({ message, receipt_id }) => [message, receipt_id])).toEqual([['something spicy', undefined], [option, undefined], ['Yes', 'first'], ['Yes', 'second']]);
  // Only the newest message leaves the page, always for the same chat. An older one could be made up.
  for (const body of sent) expect(Object.keys(body).filter((key) => !['id', 'message', 'receipt_id', 'on_screen'].includes(key))).toEqual([]);
  // With the message goes which bill the page shows, or that it shows none (D364).
  expect(sent.map(({ on_screen }) => on_screen)).toEqual([undefined, undefined, 'first', 'second']);
  expect(new Set(sent.map(({ id }) => id)).size).toBe(1);
});

test('a food ban from the chat goes with a dish added by hand, and only the newest fault offers another try', async ({ page }) => {
  await replay(page);
  const rules = { ...(recorded.profile as { rules: object }).rules, asked_for: { diet: null, allergens: ['peanut'], unlabelled_allergies: [] }, limits: {} };
  await chat(
    page,
    stream({ type: 'data-error', data: { code: 'TIME_LIMIT', message: 'That took too long.', can_retry: true } }),
    stream({ type: 'data-rules', id: 'rules', data: rules }, { type: 'data-search', id: 's', data: buildBengaluruFiveResult() }, ...words('Five fit.')),
  );
  let added: object | undefined;
  await page.route('**/api/cart', (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    added = route.request().postDataJSON() as object;
    return route.fulfill({ json: { ok: false, refusal: { code: 'ALLERGEN_CONFLICT', message: 'This dish contains peanut.' } } });
  });
  await page.goto('/order');
  await page.locator('textarea').fill('spicy');
  await send(page);
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
  await page.locator('textarea').fill('spicy, no peanuts');
  await send(page);
  await page.locator('.card .add').first().click();
  await expect(page.getByText('This dish contains peanut.')).toBeInViewport();
  await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0);
  expect(added).toMatchObject({ exclude_allergens: ['peanut'] });
});

test('the usual is one tap away and brings its bill', async ({ page }) => {
  const usual = [{ dish: toDishCard(dish), restaurant: toRestaurantCard(restaurantById(dish.restaurant_id)), times: 3, quantity: 1, last_ordered_at: new Date().toISOString() }];
  await replay(page, { '/api/suggestions': { ...recorded.suggestions, usual }, 'POST /api/cart': { ok: true, ...cart }, '/api/orders/preview': { ok: true, ...buildPreviewFromCart(cart) } });
  await page.goto('/order');
  await page.getByRole('button', { name: `My usual: ${dish.name}` }).click();
  await expect(sheet(page).getByRole('button', { name: /^Yes, order for/ })).toBeEnabled();
});

/** A host with one dish and an open group, on the real server. */
async function newGroup(request: APIRequestContext) {
  const { token } = await (await request.post('/api/eval/token', { data: { city: 'Bengaluru', diet: 'nonveg', allergens: [], budget: 500 } })).json() as { token: string };
  const headers = { authorization: `Bearer ${token}` };
  await request.post('/api/cart', { headers, data: { dish_id: dish.id, quantity: 1 } });
  const { link_token } = await (await request.post('/api/group', { headers })).json() as { link_token: string };
  return { token, headers, link: link_token };
}

test('a friend survives a lost connection and a failed leave, and is asked before a second group takes over', async ({ page, request }) => {
  const [first, second] = [await newGroup(request), await newGroup(request)];
  await page.goto(`/group#${first.link}`);
  await page.getByLabel('Your name').fill('Ravi');
  await page.getByRole('button', { name: 'Join and see the menu' }).click();
  const leave = page.getByRole('button', { name: 'Leave the group' });
  await expect(leave).toBeVisible();
  const down = { status: 503, json: { ok: false, refusal: { code: 'TEMPORARY_ERROR', message: 'Please try again.' } } };
  await page.route('**/api/group/friend', (route) => route.fulfill(down));
  await page.waitForResponse((answer) => answer.url().endsWith('/api/group/friend') && answer.status() === 503);
  await leave.click();
  await page.getByRole('button', { name: 'Yes, leave' }).click();
  await expect(page.getByText('Please try again.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Stay' })).toBeVisible();
  await page.unroute('**/api/group/friend');

  let menus = 0; // the menu fails once after a reload and comes with the next round
  await page.route('**/api/group/friend/menu', (route) => (menus++ < 1 ? route.fulfill(down) : route.continue()));
  await page.reload();
  await expect(page.getByRole('button', { name: /^Add / }).first()).toBeVisible({ timeout: 8000 });

  await page.goto(`/group#${second.link}`);
  await expect(page.getByText('You are already in a group')).toBeVisible();
  await page.getByRole('button', { name: 'Back to the other group' }).click();
  await expect(leave).toBeVisible();
  const { group } = await (await request.get('/api/group', { headers: second.headers })).json() as { group: { people: object[] } };
  expect(group.people).toHaveLength(1);
});

test('a bill is withdrawn when a friend changes the cart, and a replaced link is no longer shown', async ({ page, request }) => {
  const host = await newGroup(request);
  const join = await request.post('/api/group/join', { headers: { authorization: `Bearer ${host.link}` }, data: { name: 'Ravi', diet: 'nonveg' } });
  const friend = { authorization: `Bearer ${(await join.json() as { friend_key: string }).friend_key}` };
  const pick = (quantity: number) => request.put('/api/group/friend/items', { headers: friend, data: { dish_id: dish.id, quantity } });
  await pick(1);
  await page.addInitScript((token) => localStorage.setItem('twiggy_guest_token', token), host.token);
  await page.goto('/group');
  await page.getByRole('button', { name: 'Get a new link' }).click();
  await expect(page.locator('.code code')).toBeVisible();
  await request.post('/api/group', { headers: host.headers }); // the same host in another tab
  await expect(page.locator('.code code')).toBeHidden({ timeout: 8000 });
  await page.getByRole('button', { name: 'Show the bill for everyone' }).click();
  const yes = sheet(page).getByRole('button', { name: /^Yes, order for/ });
  await expect(yes).toBeVisible();
  await pick(0);
  await expect(yes).toBeHidden({ timeout: 8000 });
  await expect(page.getByText('The cart has changed')).toBeVisible();
});

test('a menu opened from the chat marks the foods named there, before a tap', async ({ page, request }) => {
  const { token } = await (await request.post('/api/eval/token', { data: { city: 'Bengaluru', diet: 'nonveg', allergens: [], budget: 500 } })).json() as { token: string };
  await page.addInitScript((key) => localStorage.setItem('twiggy_guest_token', key), token);
  await page.goto('/order');
  // With an empty cart code asks back without a model, and keeps the ban.
  await page.locator('textarea').fill('make it two, no dairy');
  await send(page);
  await expect(page.locator('.say form button[type=submit]')).toBeVisible();
  const asked = page.waitForRequest((sent) => sent.url().includes(`/api/restaurants/${dish.restaurant_id}/menu?chat_id=`));
  await page.getByRole('link', { name: 'Browse' }).click();
  await page.locator(`a[href*="place=${dish.restaurant_id}"]`).click();
  await asked;
  const row = page.locator('.sheet .d', { hasText: dish.name });
  await expect(row.first()).toContainText('contains dairy');
  await expect(row.getByRole('button', { name: /^Add/ })).toHaveCount(0);
});

test('a veg host and a friend who eats chicken: the bill says whose diet each dish fits, not that all is veg', async ({ page, request }) => {
  const json = async (sent: ReturnType<typeof request.post>) => await (await sent).json() as Record<string, string>;
  const { token } = await json(request.post('/api/eval/token', { data: { city: 'Bengaluru', diet: 'veg', allergens: ['peanut'], budget: 2000 } }));
  const headers = { authorization: `Bearer ${token}` };
  const open = catalog.restaurants.filter(({ is_open, city }) => is_open && city === 'Bengaluru').map(({ id }) => id);
  const chicken = catalog.dishes.find(({ name, restaurant_id }) => /chicken/i.test(name) && open.includes(restaurant_id)
    && catalog.dishes.some((other) => other.restaurant_id === restaurant_id && other.veg_type === 'veg' && !other.allergens.includes('peanut')))!;
  const veg = catalog.dishes.find((other) => other.restaurant_id === chicken.restaurant_id && other.veg_type === 'veg' && !other.allergens.includes('peanut'))!;
  await request.post('/api/cart', { headers, data: { dish_id: veg.id, quantity: 1 } });
  const { link_token } = await json(request.post('/api/group', { headers }));
  const { friend_key } = await json(request.post('/api/group/join', { headers: { authorization: `Bearer ${link_token}` }, data: { name: 'Ada', diet: 'nonveg', allergens: [] } }));
  await request.put('/api/group/friend/items', { headers: { authorization: `Bearer ${friend_key}` }, data: { dish_id: chicken.id, quantity: 1 } });

  await page.addInitScript((key) => localStorage.setItem('twiggy_guest_token', key), token!);
  const answered = page.waitForResponse('**/api/orders/preview');
  await page.goto('/order');
  await sheet(page).getByRole('button', { name: 'Show the bill' }).click();
  const { receipt: real } = await (await answered).json() as { receipt: { checks: { rule: string; says: string }[] } };
  expect(real.checks.find(({ rule }) => rule === 'diet')?.says).toBe('Every dish fits the diet of the person who eats it (Host veg, Friend 1 nonveg).');
  await expect(sheet(page)).toContainText(chicken.name);
  const checks = sheet(page).locator('.checks li');
  await expect(checks).toHaveCount(real.checks.length); // one tick for each check of the server, and none besides
  await expect(checks.first()).toContainText('Every dish fits its eater’s diet');
  await expect(checks.first()).toContainText('fits each diet');
  await expect(sheet(page)).not.toContainText(/fits a veg diet/);
});

// Found by Antigravity in the review of 006be45.
test('a diet and a food named in the talk also count on the list of kitchens, while the cart is empty', async ({ page, request }) => {
  await page.setViewportSize({ width: 1536, height: 775 });
  const { token } = (await (await request.post('/api/eval/token', {
    data: { city: 'Bengaluru', diet: 'nonveg', allergens: [], budget: 500 },
  })).json()) as { token: string };
  await page.addInitScript((key) => localStorage.setItem('twiggy_guest_token', key), token);
  await page.goto('/order');
  await page.locator('textarea').fill('make it two, no peanuts, I am vegetarian');
  await page.locator('.say form button[type=submit]').click();
  await expect(page.locator('.it')).toContainText('?');

  await page.getByRole('link', { name: 'Browse' }).click();
  // The page also lists closed kitchens, so their dishes count.
  const here = catalog.restaurants.filter(({ city }) => city === 'Bengaluru').map(({ id }) => id);
  const fitting = catalog.dishes.filter((row) => here.includes(row.restaurant_id) && row.veg_type === 'veg' && !row.allergens.includes('peanut')).length;
  await expect(page.locator('.stage [role="status"]')).toContainText(`${fitting} dishes fit you`);
});
