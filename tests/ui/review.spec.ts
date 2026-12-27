import { type APIRequestContext, expect, type Page, test } from '@playwright/test';
import { buildBengaluruFiveResult, buildCartFromDish, buildOrderFromCart, buildPreviewFromCart, catalog, dishById } from './fixtures';
import { recorded, replay, setup, stream } from './helpers';

// Faults that the review of the merged code found on 23 Dec. Where it matters the real server answers.
test.use({ ...setup, viewport: { width: 1366, height: 768 } });
test.describe.configure({ mode: 'parallel' });

const dish = dishById('D0618');
const cart = buildCartFromDish(dish);
const other = catalog.dishes.find((row) => row.restaurant_id === dish.restaurant_id && row.id !== dish.id && row.price !== dish.price)!;
const elsewhere = catalog.restaurants.find(({ id, city, is_open }) => city === 'Bengaluru' && is_open && id !== dish.restaurant_id)!;
const sheet = (page: Page) => page.locator('.sheet');
const yes = (page: Page) => sheet(page).getByRole('button', { name: /^Yes, order for/ });
const count = (page: Page, name: string) => sheet(page).locator('.line', { hasText: name }).locator('.qty');
const words = (delta: string) => [{ type: 'text-start', id: 't' }, { type: 'text-delta', id: 't', delta }, { type: 'text-end', id: 't' }];
const down = { status: 503, json: { ok: false, refusal: { code: 'TEMPORARY_ERROR', message: 'Please try again.' } } };
async function say(page: Page, text: string) {
  await page.locator('textarea').fill(text);
  await page.locator('.say form button[type=submit]').click();
}

/** A guest on the real server, known to the page. */
async function guest(page: Page, request: APIRequestContext) {
  const { token } = await (await request.post('/api/eval/token', { data: { city: 'Bengaluru', diet: 'nonveg', allergens: [], budget: 5000 } })).json() as { token: string };
  const headers = { authorization: `Bearer ${token}` };
  await page.addInitScript((key) => localStorage.setItem('twiggy_guest_token', key), token);
  const post = async (path: string, data: object = {}) => await (await request.post(path, { headers, data })).json() as Record<string, string>;
  return { headers, post, put: (dish_id: string, quantity: number) => post('/api/cart', { dish_id, quantity }) };
}

test('a question that code asks can be read, not only answered', async ({ page, request }) => {
  await guest(page, request);
  await page.goto('/order');
  await say(page, 'something nice');
  await expect(page.locator('.it')).toContainText('?');
  // This one comes from the tools, so it needs a model. The part of the answer is the same.
  const question = 'The data does not label sesame, so I cannot check any dish for it. Shall I go on anyway?';
  await page.route('**/api/chat', (route) => route.fulfill({
    headers: { 'content-type': 'text/event-stream', 'x-vercel-ai-ui-message-stream': 'v1' },
    body: stream({ type: 'data-question', data: { kind: 'clarify', question, options: ['Go on', 'Stop'] } }),
  }));
  await say(page, 'I have a sesame allergy. A dosa please');
  await expect(page.locator('.it')).toContainText('does not label sesame');
  await expect(page.getByRole('button', { name: 'Go on' })).toBeVisible();
  await expect(page.locator('.it')).toHaveCount(1);
});

test('a menu that does not load is asked for in peace', async ({ page, request }) => {
  const host = await guest(page, request);
  await host.put(dish.id, 1);
  const { link_token } = await host.post('/api/group');
  let menus = 0;
  await page.route('**/api/group/friend/menu', (route) => { menus += 1; return route.fulfill(down); });
  await page.goto(`/group#${link_token}`);
  await page.getByLabel('Your name').fill('Ravi');
  await page.getByRole('button', { name: 'Join and see the menu' }).click();
  await expect(page.getByRole('button', { name: 'Leave the group' })).toBeVisible();
  await page.waitForTimeout(3000);
  expect(menus).toBeGreaterThan(0);
  expect(menus).toBeLessThan(5);
});

test('Browse: a request to the kitchen goes with the dish or not at all, also over "Replace the cart"', async ({ page, request }) => {
  const mine = await guest(page, request);
  await mine.put(dish.id, 1);
  const sent: { dish_id: string; kitchen_requests?: string[] }[] = [];
  page.on('request', (req) => { if (req.method() === 'POST' && req.url().endsWith('/api/cart')) sent.push(req.postDataJSON()); });
  await page.goto(`/browse?place=${elsewhere.id}`);
  await sheet(page).getByRole('button', { name: /^Ask the kitchen for / }).first().click();
  await page.getByRole('button', { name: 'No onion' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
  await sheet(page).getByRole('button', { name: /^Add / }).first().click();
  await page.getByRole('button', { name: 'Replace the cart' }).click();
  await expect(sheet(page).getByRole('button', { name: 'Show the bill' })).toBeVisible();
  const { items } = await (await request.get('/api/cart', { headers: mine.headers })).json() as { items: { kitchen_requests?: { text: string }[] }[] };
  expect(items.map(({ kitchen_requests }) => kitchen_requests?.map(({ text }) => text))).toEqual([['No onion']]);
  expect(sent.length).toBeGreaterThan(1);
  for (const { kitchen_requests } of sent) expect(kitchen_requests).toEqual(['No onion']);
});

test('a dish of another kitchen while a group is open: the way on is the group, not a button that cannot work', async ({ page, request }) => {
  const host = await guest(page, request);
  await host.put(dish.id, 1);
  await host.post('/api/group');
  await page.goto(`/browse?place=${elsewhere.id}`);
  await sheet(page).getByRole('button', { name: /^Add / }).first().click();
  await expect(page.getByText('End your group order at')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Replace the cart' })).toHaveCount(0);
  await page.getByRole('link', { name: 'To the group' }).click();
  await expect(page.getByRole('button', { name: 'Close the group' })).toBeVisible();
});

test('a group bill never shows old lines above a new total', async ({ page, request }) => {
  const host = await guest(page, request);
  await host.put(dish.id, 1);
  const { link_token } = await host.post('/api/group');
  const { friend_key } = await (await request.post('/api/group/join', { headers: { authorization: `Bearer ${link_token}` }, data: { name: 'Ravi', diet: 'nonveg' } })).json() as { friend_key: string };
  await request.put('/api/group/friend/items', { headers: { authorization: `Bearer ${friend_key}` }, data: { dish_id: dish.id, quantity: 1 } });
  await page.goto('/order');
  await sheet(page).getByRole('button', { name: 'Show the bill' }).click();
  await expect(sheet(page).locator('.person')).toHaveCount(2);
  const before = await (await request.get('/api/group', { headers: host.headers })).json() as object;
  await page.route('**/api/group', (route) => route.fulfill({ json: before })); // the group is behind
  const more = sheet(page).getByRole('button', { name: /^One more/ });
  await more.click();
  await expect(yes(page)).toHaveText(new RegExp(`${(dish.price * 3).toLocaleString('en-IN')}`));
  await expect(sheet(page).locator('.qty')).toContainText('2');
  await more.click();
  await expect(yes(page)).toHaveText(new RegExp(`${(dish.price * 4).toLocaleString('en-IN')}`));
  await page.unroute('**/api/group');
  await expect(sheet(page).locator('.person')).toHaveCount(2, { timeout: 8000 });
});

test('the rules of a guest are not lost when they do not reach the new account at once', async ({ page }) => {
  await page.goto('/profile');
  await page.locator('.chips .chip').first().click();
  await page.getByRole('button', { name: /^Peanut/ }).click();
  await page.getByRole('button', { name: 'Save my rules' }).click();
  await expect(page.getByText(/^Saved at/)).toBeVisible();
  await page.goto('/signup');
  await expect(page.getByText('Avoid: No peanut')).toBeVisible();
  let failed = 0;
  await page.route('**/api/profile', (route) => (route.request().method() === 'PUT' && failed++ < 1 ? route.fulfill({ status: 500, json: { ok: false } }) : route.continue()));
  await page.getByLabel('Your name').fill('Ada');
  await page.getByLabel('Email').fill(`left-${Date.now()}@example.com`);
  await page.getByLabel('Password').fill('a long password');
  await page.getByRole('button', { name: 'Create my account' }).click();
  await expect(page.getByText('your rules did not come with you yet')).toBeVisible();
  await page.getByRole('button', { name: 'Take my rules along' }).click();
  await page.waitForURL('**/profile');
  await expect(page.getByRole('button', { name: /^Peanut/ })).toHaveAttribute('aria-pressed', 'true');

  await page.route('**/api/auth/sign-out', (route) => route.fulfill({ status: 500, json: { message: 'no' } }));
  await page.getByRole('button', { name: 'Log out' }).click();
  await expect(page.getByText('You are still logged in')).toBeVisible();
  await expect(page).toHaveURL(/\/profile$/);
});

test('"Order this again" asks before a cart goes, and brings that order and nothing else', async ({ page, request }) => {
  const user = await guest(page, request);
  const old = async (dish_id: string) => {
    await user.put(dish_id, 2);
    const { confirmation_id } = await user.post('/api/orders/preview');
    const { order_id } = await user.post('/api/orders', { confirmation_id });
    await user.post(`/api/orders/${order_id}/cancel`);
  };
  await old(dish.id);
  await user.put(dish.id, 1);
  await user.put(other.id, 1);
  await page.goto('/orders');
  const again = page.getByRole('button', { name: 'Order this again' });
  await again.click();
  await expect(page.getByText('Your cart is not empty')).toBeVisible();
  await page.getByRole('button', { name: 'Keep it' }).click();
  expect((await (await request.get('/api/cart', { headers: user.headers })).json() as { item_count: number }).item_count).toBe(2);
  await again.click();
  await page.getByRole('button', { name: 'Replace the cart' }).click();
  await expect(yes(page)).toBeEnabled();
  await expect(sheet(page).locator('.line')).toHaveCount(1);
  await expect(count(page, dish.name)).toContainText('2');
});

for (const [name, limits, quantity, kept] of [
  ['without a bill in the chat', { max_total: 300 }, 1, true], ['for the whole order', { max_total: 300, whole_order: true }, 2, true], ['for the smaller order', { max_total: 300 }, 2, false],
] as const) {
  test(`a price limit from the chat and a bill made by hand: ${name}`, async ({ page }) => {
    const rules = { ...(recorded.profile as { rules: object }).rules, asked_for: null, limits };
    const made = buildPreviewFromCart(cart);
    const bill = quantity === 2 ? [{ type: 'data-cart', data: cart }, { type: 'data-receipt', data: { receipt_id: 'r1', expires_at: made.expires_at, receipt: made.receipt } }] : [];
    const after = buildCartFromDish(dish, quantity);
    await replay(page, {
      '/api/chat': stream({ type: 'data-rules', id: 'rules', data: rules }, { type: 'data-search', id: 's', data: buildBengaluruFiveResult() }, ...bill, ...words('Five fit.')),
      'POST /api/cart': { ok: true, ...after }, 'PATCH /api/cart': { ok: true, ...after },
    });
    let asked: { max_total?: number } | undefined;
    await page.route('**/api/orders/preview', (route) => { asked = route.request().postDataJSON() as object; return route.fulfill({ json: { ok: true, ...buildPreviewFromCart(after) } }); });
    await page.goto('/order');
    await say(page, 'spicy under 300');
    if (quantity === 2) await sheet(page).getByRole('button', { name: /^One more/ }).click();
    else await page.locator('.card .add').first().click();
    await expect.poll(() => asked).toBeDefined();
    expect(asked!.max_total).toBe(kept ? 300 : undefined);
  });
}

test('"Stop" still tells what the server did, and a yes on its way cannot be stopped', async ({ page }) => {
  const made = buildPreviewFromCart(cart);
  let orders: object[] = [];
  let chats = 0;
  await replay(page, { '/api/cart': { ok: true, ...cart } });
  await page.route('**/api/orders', (route) => route.fulfill({ json: { ok: true, orders } }));
  await page.route('**/api/chat', (route) => {
    chats += 1;
    if (chats > 1) return; // no answer: the server is still at work
    return route.fulfill({ headers: { 'content-type': 'text/event-stream', 'x-vercel-ai-ui-message-stream': 'v1' }, body: stream({ type: 'data-receipt', data: { receipt_id: 'r1', expires_at: made.expires_at, receipt: made.receipt } }, ...words('Shall I?')) });
  });
  await page.goto('/order');
  await say(page, 'kadai');
  await yes(page).click();
  await expect(page.getByRole('button', { name: 'Stop' })).toBeDisabled();
  await page.reload();
  chats = 1;
  await say(page, 'yes, order it');
  orders = [{ ...buildOrderFromCart(cart), placed_at: new Date().toISOString() }];
  await page.getByRole('button', { name: 'Stop' }).click();
  await expect(page.getByText('It is not ordered twice')).toBeVisible();
});

test('a group that does not load says so and can be asked again', async ({ page }) => {
  await replay(page);
  let looks = 0;
  await page.route('**/api/group', (route) => (looks++ < 1 ? route.fulfill(down) : route.fulfill({ json: recorded.group })));
  await page.goto('/group');
  await expect(page.getByText('I cannot reach the server')).toBeVisible();
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByText('One order, many plates')).toBeVisible();
});

for (const [width, height] of [[390, 844], [844, 390], [1366, 768]] as const) {
  test(`a new talk can be started with a full cart, at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await replay(page, { '/api/cart': { ok: true, ...cart }, '/api/chat': stream(...words('No dairy, understood.')) });
    await page.goto('/order');
    await say(page, 'no dairy');
    await expect(page.locator('.it')).toHaveText('No dairy, understood.');
    await page.getByRole('button', { name: 'Start new' }).click();
    await expect(page.locator('.it')).toHaveCount(0);
  });
}

// The limit on guessing passwords is proven by tests/hidden/account-smoke.mjs. Here it would lock out the other tests.
test('many people behind one address can open the app', async ({ request }) => {
  const reads = await Promise.all(Array.from({ length: 130 }, () => request.get('/api/auth/get-session')));
  expect(new Set(reads.map((answer) => answer.status()))).toEqual(new Set([200]));
});
