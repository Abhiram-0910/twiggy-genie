import { expect, type Page, test } from '@playwright/test';
import { catalog, buildBengaluruFiveResult, buildCartFromDish, buildMenuFor, buildOrderFromCart, buildPreviewFromCart } from './fixtures';
import { notLabelled } from '../../src/domain/receipt';
import { inView, recorded, replay, setup, shoot, stream } from './helpers';

// States that a real server shows only now and then. Each answer has the shape of the contract, with rows of the dataset.
test.use({ ...setup, viewport: { width: 1366, height: 768 } });
test.describe.configure({ mode: 'parallel' });

const dish = catalog.dishes.find(({ price, restaurant_id }) => price > 100 && catalog.restaurants.some(({ id, is_open, city }) => id === restaurant_id && is_open && city === 'Bengaluru'))!;
const cart = buildCartFromDish(dish, 2);
const profile = (recorded.profile as { profile: Parameters<typeof buildMenuFor>[1] }).profile;
const receiptPart = (over: object = {}) => ({ type: 'data-receipt', data: { receipt_id: 'r1', expires_at: new Date(Date.now() + 600_000).toISOString(), receipt: buildPreviewFromCart(cart).receipt, ...over } });
const answer = (...parts: Parameters<typeof stream>) => stream({ type: 'data-cart', id: 'cart', data: cart }, ...parts);
const words = (delta: string) => [{ type: 'text-start', id: 't' }, { type: 'text-delta', id: 't', delta }, { type: 'text-end', id: 't' }];

async function ask(page: Page, text = dish.name) {
  await page.goto('/order');
  await page.locator('textarea').fill(text);
  await page.locator('.say form button[type=submit]').click();
}
const stage = (page: Page) => page.locator('.stage');
const sheet = (page: Page) => page.locator('.sheet');

test('nothing fits: the rule that took the last dishes, and the nearest safe dish can be taken', async ({ page }) => {
  const found = buildBengaluruFiveResult();
  const near = found.restaurants[0]!;
  const { dishes: [first], ...place } = near;
  const none = {
    ...found, restaurants: [], fitting_dishes: 0, removed_last_dishes: 'price', counts: [...found.counts.slice(0, 2), { rule: 'price', says: 'Up to ₹50 per dish', dishes_left: 0 }],
    nearest_miss: { restaurant: place, dish: first, breaks: [{ rule: 'price', wanted: 'Up to ₹50 per dish', actual: `₹${first!.price} per dish` }] },
  };
  await replay(page, { '/api/chat': stream({ type: 'data-search', id: 's', data: none }, ...words('Nothing costs that little.')), 'POST /api/cart': { ok: true, ...cart }, '/api/orders/preview': { ok: true, ...buildPreviewFromCart(cart) } });
  await ask(page, 'anything under ₹50');
  await expect(stage(page)).toContainText('The last dishes went with “Up to ₹50”');
  await expect(stage(page)).toContainText(first!.name);
  await shoot(page, 'order-10-nothing-fits');
  await page.getByRole('button', { name: 'Take it anyway' }).click();
  await expect(sheet(page).locator('.live.ready')).toBeVisible();
});

test('a dish of another kitchen: the cart is replaced only after a yes', async ({ page }) => {
  let replaced = false;
  await replay(page, { '/api/chat': answer(receiptPart(), ...words('Here is your bill.')), [`/api/restaurants/${dish.restaurant_id}/menu`]: { ok: true, ...buildMenuFor(dish.restaurant_id, profile) } });
  await page.route('**/api/cart', async (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    replaced = (route.request().postDataJSON() as { replace_cart: boolean }).replace_cart;
    return route.fulfill({ json: replaced ? { ok: true, ...cart } : { ok: false, refusal: { code: 'OTHER_RESTAURANT_IN_CART', message: 'for a model: pass replace_cart' } } });
  });
  await ask(page);
  await page.locator('.card .add:not(.in)').first().click();
  await expect(page.getByText('One kitchen for each order')).toBeVisible();
  await expect(stage(page)).not.toContainText('replace_cart');
  expect(replaced).toBe(false);
  await shoot(page, 'order-11-other-kitchen');
  await page.getByRole('button', { name: 'Replace the cart' }).click();
  await expect.poll(() => replaced).toBe(true);
});

test('a food without a label is kept as a rule and the bill says that it is not known', async ({ page }) => {
  const { receipt } = buildPreviewFromCart(cart);
  const note = notLabelled('mustard');
  await replay(page, {
    '/api/profile': { ok: true, profile: { ...profile, unlabelled_allergies: ['mustard'] } },
    '/api/chat': answer({ type: 'data-receipt', data: { receipt_id: 'r1', expires_at: new Date(Date.now() + 600_000).toISOString(), receipt: { ...receipt, not_known: [note] } } }, ...words('Two of them are on the bill. The data has no label for mustard. Say yes when I should place it.')),
  });
  await page.goto('/order');
  await expect(sheet(page)).toContainText('No mustard');
  await ask(page);
  await expect(sheet(page).locator('.note')).toContainText(note);
  await shoot(page, 'order-12-not-labelled');
});

test('the closed note begins with the foods without a label, and none is lost at any size', async ({ page }) => {
  const { receipt } = buildPreviewFromCart(cart);
  const cases: [string[], string][] = [
    [['mustard'], 'Mustard: not labelled'], [['mustard', 'sesame'], 'Mustard, Sesame: not labelled'],
    [['mustard', 'sesame', 'fish', 'onion', 'garlic'], 'Mustard and 4 more: not labelled'],
  ];
  for (const [foods, line] of cases) {
    const not_known = [...foods.map(notLabelled), 'The data has no delivery fee, tax or discount. The total is the sum of the dishes.'];
    await replay(page, { '/api/chat': answer({ type: 'data-receipt', data: { receipt_id: 'r1', expires_at: new Date(Date.now() + 600_000).toISOString(), receipt: { ...receipt, not_known } } }, ...words('Two.')) });
    await ask(page);
    const shut = sheet(page).locator('.note summary > span');
    for (const [width, height] of [[1536, 775], [390, 844], [844, 390], [360, 640]] as const) {
      await page.setViewportSize({ width, height });
      await expect(shut).toContainText(line);
      expect(await shut.evaluate((el) => el.scrollWidth <= el.clientWidth), `${line} at ${width}x${height} is cut off`).toBe(true);
      await expect.poll(() => inView(page, '.sheet .foot .live'), `${width}x${height}`).toEqual([]); // the parts move to their new places first
    }
    await sheet(page).locator('.note summary').click();
    for (const food of foods) await expect(sheet(page).locator('.note li', { hasText: notLabelled(food) })).toBeVisible();
    await page.unrouteAll({ behavior: 'ignoreErrors' });
  }
});

test('the question above the budget comes in the same sheet, and "Change it" brings a new bill', async ({ page }) => {
  const { receipt } = buildPreviewFromCart(cart, true);
  await replay(page, {
    '/api/chat': answer(receiptPart({ receipt }), ...words('Two of them are on the bill.')),
    'POST /api/orders': { ok: false, refusal: { code: 'SECOND_CONFIRMATION_NEEDED', message: 'again', confirmation_id: 'second', expires_at: new Date(Date.now() + 600_000).toISOString() } },
  });
  // The cart follows the tap, as on the server. An answer that does not is no answer of ours.
  let now = cart;
  await page.route('**/api/cart', (route) => {
    if (route.request().method() === 'PATCH') now = buildCartFromDish(dish, (route.request().postDataJSON() as { quantity: number }).quantity);
    return route.fulfill({ json: { ok: true, ...now } });
  });
  await page.route('**/api/orders/preview', (route) => route.fulfill({ json: { ok: true, ...buildPreviewFromCart(now, true) } }));
  await ask(page);
  await expect(sheet(page).locator('.checks li.hot')).toHaveCount(1); // said before the yes
  await page.locator('.card .add, .qty button:last-child').last().click();
  await expect(sheet(page).locator('.live.ready')).toBeVisible();
  await expect(stage(page).locator('.it')).toContainText(`3 ${dish.name} now. The bill: 3 dishes, ₹${(dish.price * 3).toLocaleString('en-IN')} in all.`);
  await expect(sheet(page).locator('.qty')).toContainText('3');
  await sheet(page).locator('.live.ready').click();
  await expect(sheet(page)).toContainText('Nothing is ordered yet');
  await expect(sheet(page).getByRole('button', { name: 'Order anyway' })).toBeVisible();
  await shoot(page, 'order-07-over-budget');
  await page.getByRole('button', { name: 'Change it' }).click();
  await expect(sheet(page).getByRole('button', { name: /^Yes, order for/ })).toBeVisible();
});

test('a bill that is too old loses its yes and says why', async ({ page }) => {
  await replay(page, { '/api/cart': { ok: true, ...cart } });
  const old = answer(receiptPart({ expires_at: 'OLD' })).replace('"OLD"', `"${new Date(Date.now() - 1000).toISOString()}"`);
  await page.route('**/api/chat', (route) => route.fulfill({ headers: { 'content-type': 'text/event-stream', 'x-vercel-ai-ui-message-stream': 'v1' }, body: old }));
  await ask(page);
  await expect(page.getByText('That bill is too old')).toBeVisible();
  await expect(sheet(page).getByRole('button', { name: 'Show the bill' })).toBeVisible();
  await shoot(page, 'order-13-old-bill');
});

test('a group bill stands under the person who eats it, and only the own lines can be changed', async ({ page }) => {
  const lines = cart.items;
  const theirs = lines.map((line) => ({ ...line, name: `${line.name} (Friend 1)` }));
  const both = { ...cart, items: [...lines, ...theirs], total: cart.total * 2, item_count: cart.item_count * 2 };
  const people = [{ number: 0, label: 'Host', name: null, lines, total: cart.total, rules: null }, { number: 1, label: 'Friend 1', name: 'Ada', lines, total: cart.total, rules: { diet: 'jain', allergens: [], unlabelled_allergies: [] } }];
  await replay(page, {
    '/api/cart': { ok: true, ...both }, '/api/orders/preview': { ok: true, ...buildPreviewFromCart(both) },
    '/api/group': { ok: true, group: { restaurant: cart.restaurant, people, total: both.total, expires_at: new Date(Date.now() + 600_000).toISOString() } },
  });
  await page.goto('/order');
  await sheet(page).getByRole('button', { name: 'Show the bill' }).click();
  await expect(sheet(page).locator('.person')).toHaveText([/You/, /Ada/]);
  await expect(sheet(page).locator('.qty')).toHaveCount(1);
  await expect(sheet(page).locator('.checks')).toContainText(`₹${both.total.toLocaleString('en-IN')} is over your ₹500 budget`);
  await shoot(page, 'order-14-bill-by-person');
});

test('both models down: the reason, and a way to go on by hand', async ({ page }) => {
  await replay(page, { '/api/chat': stream({ type: 'data-error', data: { code: 'MODEL_UNAVAILABLE', message: 'Genie cannot answer right now.', can_retry: true } }) });
  await ask(page);
  await expect(page.getByText('I cannot think right now')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(1);
  await expect(page.getByRole('link', { name: 'Pick by hand' })).toHaveAttribute('href', '/browse');
  await shoot(page, 'order-15-models-down');
});

test('a lost connection: what the server carried out already is not sent again', async ({ page }) => {
  let sent = 0;
  let filled = false;
  await replay(page);
  await page.route('**/api/cart', (route) => route.fulfill({ json: { ok: true, ...(filled ? cart : recorded.cart) } }));
  await page.route('**/api/chat', (route) => {
    sent += 1;
    filled = true;
    return route.abort();
  });
  await ask(page);
  await expect(page.getByText('The connection broke')).toBeVisible();
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByText('Not sent twice')).toBeVisible();
  await shoot(page, 'order-16-not-sent-twice');
  expect(sent).toBe(1);
});

test('an order that went through while the connection was gone is found', async ({ page }) => {
  const order = buildOrderFromCart(cart);
  await replay(page);
  let placed = false; // an order from before the page was opened is no news, so it comes with the yes
  await page.route('**/api/orders', (route) => route.fulfill({ json: { ok: true, orders: placed ? [{ ...order, placed_at: new Date().toISOString() }] : [] } }));
  await page.route('**/api/chat', (route) => {
    placed = true;
    return route.abort();
  });
  await ask(page, 'yes');
  await expect(page.getByText('It is not ordered twice')).toBeVisible();
  await expect(sheet(page).locator('.word')).toBeVisible();
});

test('a cancelled order says so and offers the next one', async ({ page }) => {
  const order = buildOrderFromCart(cart, 'CANCELLED');
  await replay(page, { '/api/chat': stream({ type: 'data-order', id: 'o', data: { ...order, can_cancel: false, next_status: null, seconds_to_next: null } }, ...words('Cancelled.')) });
  await ask(page, 'cancel it');
  await expect(sheet(page).getByRole('status')).toHaveAttribute('aria-label', 'Cancelled');
  await shoot(page, 'order-09-cancelled');
  await page.getByRole('button', { name: 'Order something else' }).click();
  await expect(page.locator('.app')).toHaveAttribute('data-s', 'ask');
});

test('an ended login has one way on', async ({ page }) => {
  const out = { ok: false, refusal: { code: 'UNAUTHENTICATED', message: 'Please log in.' } };
  await replay(page, { '/api/profile': out, '/api/cart': out, '/api/chat': JSON.stringify(out) });
  for (const address of ['/orders', '/browse', '/profile', '/group']) {
    await page.goto(address);
    if (address === '/orders') continue; // orders answered, so the page has nothing to complain about
    await expect(page.getByText('Your login has ended'), address).toBeVisible();
  }
  await shoot(page, 'login-ended');
  await page.getByRole('button', { name: 'Start again' }).click();
  await expect(page.getByText('Where are you?')).toBeVisible();
});

test('no network: every page says it and tries again', async ({ page }) => {
  await replay(page, { '/api/profile': null, '/api/cart': null, 'GET /api/orders': null, '/api/suggestions': null, '/api/group': null });
  for (const address of ['/browse', '/orders', '/profile', '/group']) {
    await page.goto(address);
    await expect(page.getByRole('button', { name: 'Try again' }), address).toBeVisible();
  }
});

test('no network and nobody known: the page does not wait for ever', async ({ page }) => {
  await page.route('**/api/**', (route) => route.abort());
  for (const address of ['/order', '/browse', '/orders', '/profile', '/group']) {
    await page.goto(address);
    await expect(page.getByRole('button', { name: 'Try again' }).first(), address).toBeVisible();
  }
});

test('D326: a spoken yes goes to the server, which decides; spoken words stand in the field first', async ({ page }) => {
  let sent = 0;
  let last: object = {};
  await page.addInitScript(() => {
    class Fake { onresult?: (event: object) => void; onend?: () => void; start() { setTimeout(() => { this.onresult?.({ results: [[{ transcript: (window as unknown as { heard: string }).heard }]] }); this.onend?.(); }, 50); } stop() {} abort() {} }
    Object.assign(window, { webkitSpeechRecognition: Fake, SpeechRecognition: Fake, heard: 'something spicy' });
  });
  await replay(page);
  await page.route('**/api/chat', (route) => {
    sent += 1;
    last = route.request().postDataJSON() as object;
    return route.fulfill({ headers: { 'content-type': 'text/event-stream', 'x-vercel-ai-ui-message-stream': 'v1' }, body: answer(receiptPart()) });
  });
  await page.goto('/order');
  await page.getByRole('button', { name: 'Speak' }).click();
  await expect(page.locator('textarea')).toHaveValue('something spicy');
  await expect(page.getByText('This is what I heard')).toBeVisible();
  await shoot(page, 'order-17-heard');
  expect(sent).toBe(0);
  await page.locator('.say form button[type=submit]').click();
  await expect(sheet(page).locator('.live.ready')).toBeVisible();
  await page.evaluate(() => Object.assign(window, { heard: 'haan' }));
  await page.getByRole('button', { name: 'Speak' }).click();
  await expect(page.locator('textarea')).toHaveValue('haan');
  await page.locator('.say form button[type=submit]').click();
  await expect.poll(() => sent).toBe(2);
  expect(last).toMatchObject({ message: 'haan', spoken: true });
  await shoot(page, 'order-18-spoken-yes');
});
