import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, type Page, test } from '@playwright/test';
import { buildCartFromDish, buildOrderFromCart, buildPreviewFromCart, catalog } from './fixtures';
import { faults, recorded, replay, setup, shoot, stream } from './helpers';

// Open points of the checklist of 62 pages, area 8. The number in brackets is page.position in private/checklist-status.md.
test.use({ ...setup, viewport: { width: 1366, height: 768 } });
test.describe.configure({ mode: 'parallel' });

const dish = catalog.dishes.find(({ price, restaurant_id }) => price > 100 && catalog.restaurants.some(({ id, is_open, city }) => id === restaurant_id && is_open && city === 'Bengaluru'))!;
const cart = buildCartFromDish(dish, 2);
const words = (delta: string, id = 't') => [{ type: 'text-start', id }, { type: 'text-delta', id, delta }, { type: 'text-end', id }];
const step = (tool: string, says: string, over: object = {}) => ({ type: 'data-step', id: tool + says, data: { tool, says, state: 'done', args: {}, added: [], at: '2026-12-25T06:30:05.000Z', ms: 420, ...over } });
const events = (...orders: object[]) => ({ headers: { 'content-type': 'text/event-stream' }, body: orders.map((order) => `data: ${JSON.stringify(order)}\n\n`).join('') });
const order = { ...buildOrderFromCart(cart), placed_at: new Date().toISOString() };
const at = (status: string, over: object = {}) => ({ ...order, status, next_status: null, seconds_to_next: null, can_cancel: false, ...over });
async function ask(page: Page, text = dish.name) {
  await page.goto('/order');
  await page.locator('textarea').fill(text);
  await page.locator('.say form button[type=submit]').click();
}

test('[47.06, 47.07, 48.01, 48.02, 48.03] the words stand there while the server is still speaking, the step before its result, and the field stays usable', async ({ page }) => {
  let finish = () => {};
  const over = new Promise<void>((resolve) => { finish = resolve; });
  let ended = false;
  // A real connection that stays open. The page must not wait for its end.
  const server = createServer((_, response) => {
    const send = (part: object) => response.write(`data: ${JSON.stringify(part)}\n\n`);
    response.writeHead(200, { 'content-type': 'text/event-stream', 'x-vercel-ai-ui-message-stream': 'v1' });
    send({ type: 'start', messageId: 'm1' });
    send(step('get_menu', 'Reading the menu of Dosa Co 25', { state: 'running', ms: undefined }));
    send({ type: 'text-start', id: 't' });
    send({ type: 'text-delta', id: 't', delta: 'The first half stands here' });
    void over.then(() => {
      send({ type: 'text-delta', id: 't', delta: ', and now the second.' });
      send({ type: 'text-end', id: 't' });
      send({ type: 'finish' });
      ended = true;
      response.end('data: [DONE]\n\n');
    });
  });
  await new Promise<void>((resolve) => server.listen(0, resolve));
  try {
    await replay(page);
    await page.route('**/api/chat', (route) => route.continue({ url: `http://localhost:${(server.address() as AddressInfo).port}/api/chat` }));
    await ask(page);
    await expect(page.locator('.stage')).toContainText(/The first half stands here|Reading the menu of Dosa Co 25/);
    expect(ended).toBe(false);
    await page.locator('textarea').fill('typed while Genie speaks');
    await expect(page.locator('textarea')).toHaveValue('typed while Genie speaks');
    await expect(page.getByRole('button', { name: 'Stop' })).toBeEnabled();
    expect(ended).toBe(false);
    finish();
    await expect(page.locator('.it')).toContainText('and now the second.');
  } finally {
    finish();
    server.close();
  }
});

test('[48.10, 48.11, 48.12, 48.13, 48.14, 48.15, 48.20, 48.23, 48.24, L12] the folded list shows tool, purpose, input, result, time and failure, and no secret', async ({ page }) => {
  await replay(page, { '/api/chat': stream(
    step('search_restaurants', 'Searching: up to ₹300 a dish, without peanut', { args: { max_price: 300, exclude_allergens: ['peanut'], confirmation_id: 'conf_never_shown' }, result: { dishes: 5 } }),
    step('add_to_cart', 'Adding 1 x Peanut Chaat', { args: { dish_id: 'D0001', quantity: 1 }, state: 'refused', refusal_code: 'ALLERGEN_CONFLICT', problem: 'Peanut Chaat lists peanut.' }),
    { type: 'data-cart', id: 'cart', data: cart },
    step('preview_order', 'Checking the cart for a receipt', { ms: 80, result: { total: 544 } }), ...words('Look at these.'),
  ) });
  await ask(page);
  const trace = page.locator('.trace');
  await expect(trace).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('ol.steps')).toHaveCount(0);
  await trace.click();
  const rows = page.locator('ol.steps li');
  await expect(rows.nth(0)).toContainText('Searching: up to ₹300 a dish, without peanut');
  await expect(rows.nth(0)).toContainText('search_restaurants · max_price 300 · exclude_allergens peanut');
  await expect(rows.nth(0)).toContainText(/5 dishes fit · at 12:00:05 pm · 0\.4 seconds/i);
  await expect(rows.nth(1)).toContainText('Refused: Peanut Chaat lists peanut.');
  await expect(rows.nth(2)).toContainText('₹544');
  await expect(page.locator('.stage .after')).toHaveCount(0); // the figure would lie on the list
  await expect(page.locator('ol.steps')).not.toContainText(/conf_|confirmation|twg_|Bearer/);
  await expect(trace.locator('.icon')).toHaveCSS('rotate', '180deg'); // while it turns it is 2 px wider
  await shoot(page, 'order-20-steps');
  expect(await faults(page)).toEqual([]);
});

test('[52.06, 52.07, 51.13, 51.14, 51.16, 51.17, L13] a late or double event changes nothing, also after a new connection and a reload', async ({ page }) => {
  let looks = 0;
  await replay(page, { '/api/chat': stream({ type: 'data-order', data: order }, ...words('Your order is placed.')) });
  let placed = false; // an order from before the page was opened is no news
  await page.route('**/api/orders', (route) => route.fulfill({ json: { ok: true, orders: placed ? [at('PREPARING')] : [] } }));
  await page.route('**/api/orders/*/stream', (route) => {
    placed = true;
    looks += 1;
    // The first connection ends after a late "Placed". The second begins with an old one.
    return route.fulfill(looks === 1 ? events(at('PREPARING'), at('PREPARING'), at('PLACED')) : events(at('ACCEPTED'), at('PREPARING')));
  });
  await ask(page, 'yes');
  const word = page.locator('.sheet .word');
  await expect(word).toHaveAttribute('aria-label', 'Cooking');
  await expect(page.locator('.road li.on')).toHaveText(['Placed', 'Accepted', 'Cooking']);
  await expect(page.locator('.road li:not(.on)')).toHaveText(['On the way', 'Delivered']);
  await expect.poll(() => looks, { timeout: 8_000 }).toBeGreaterThan(1);
  await expect(word).toHaveAttribute('aria-label', 'Cooking');
  await page.goto('/orders');
  await expect(page.locator('.stage .word')).toHaveAttribute('aria-label', 'Cooking');
  await expect(page.locator('.stage')).toContainText(`About ${order.eta_minutes} min`);
});

test('[51.10] a cancellation in another tab reaches this page by itself', async ({ page }) => {
  await replay(page, { '/api/chat': stream({ type: 'data-order', data: order }, ...words('Your order is placed.')) });
  await page.route('**/api/orders/*/stream', (route) => route.fulfill(events(at('PLACED'), at('CANCELLED'))));
  await ask(page, 'yes');
  await expect(page.locator('.sheet .word')).toHaveAttribute('aria-label', 'Cancelled');
});

test('[51.19, 52.04] two orders on their way stand apart, each with its kitchen, total and status', async ({ page }) => {
  const second = { ...at('PLACED'), order_id: 'ord_second', total: 343, restaurant: { restaurant_id: 'R001', name: 'Chaat Hub 1' } };
  await replay(page, { 'GET /api/orders': { ok: true, orders: [second, at('PREPARING')] } });
  // The news of one order must not touch the other.
  await page.route('**/api/orders/*/stream', (route) => (route.request().url().includes('ord_second') ? route.fulfill(events({ ...second, status: 'ACCEPTED' })) : route.abort()));
  await page.goto('/orders');
  const rows = page.locator('.pick-row');
  await expect(rows.nth(0)).toContainText('Chaat Hub 1');
  await expect(rows.nth(0)).toContainText('₹343');
  await expect(rows.nth(0)).toContainText('Accepted');
  await expect(rows.nth(1)).toContainText(order.restaurant.name);
  await expect(rows.nth(1)).toContainText('Cooking');
});

test('[49.06, 49.12, 49.13] a swap: the new dish and its total stand in the cart at once, and the old one is gone', async ({ page }) => {
  const other = buildCartFromDish(catalog.dishes.find(({ restaurant_id, id }) => restaurant_id === dish.restaurant_id && id !== dish.id)!, 1);
  let sent = 0;
  const bill = (one: typeof cart) => ({ type: 'data-receipt', id: 'receipt', data: { receipt_id: `r${one.total}`, expires_at: new Date(Date.now() + 600_000).toISOString(), receipt: buildPreviewFromCart(one).receipt } });
  await replay(page);
  await page.route('**/api/chat', (route) => {
    const now = (sent += 1) === 1 ? cart : other;
    return route.fulfill({ headers: { 'content-type': 'text/event-stream', 'x-vercel-ai-ui-message-stream': 'v1' }, body: stream({ type: 'data-cart', id: 'cart', data: now }, bill(now), ...words('Here is your bill.')) });
  });
  await ask(page);
  const sheet = page.locator('.sheet');
  await expect(sheet).toContainText(cart.items[0]!.name);
  await expect(sheet).toContainText(`₹${cart.total}`);
  await page.locator('textarea').fill('swap it');
  await page.locator('.say form button[type=submit]').click();
  await expect(sheet).toContainText(other.items[0]!.name);
  await expect(sheet).toContainText(`₹${other.total}`);
  await expect(sheet).not.toContainText(cart.items[0]!.name);
});

test('[33.19] what a user or a model writes is text on the page and never runs', async ({ page }) => {
  const evil = '<img src=x onerror="window.hacked=1"><script>window.hacked=1</script>';
  await replay(page, { '/api/chat': stream(...words(`Result: ${evil}`)) });
  await ask(page, evil);
  await expect(page.locator('.it')).toContainText(evil);
  await expect(page.locator('.talk .me')).toHaveText(evil);
  expect(await page.evaluate(() => (window as unknown as { hacked?: number }).hacked)).toBeUndefined();
  await expect(page.locator('.talk img, .talk script')).toHaveCount(0);
});

test('after "I had to stop" a message is not sent again when the server has done something for it', async ({ page }) => {
  let sent = 0;
  await replay(page);
  await page.route('**/api/cart', (route) => route.fulfill({ json: { ok: true, ...(sent ? cart : recorded.cart) } }));
  await page.route('**/api/chat', (route) => {
    sent += 1;
    return route.fulfill({ headers: { 'content-type': 'text/event-stream', 'x-vercel-ai-ui-message-stream': 'v1' }, body: stream({ type: 'data-error', data: { code: 'TIME_LIMIT', message: 'That took too long.', can_retry: true } }) });
  });
  await ask(page);
  await expect(page.getByText('I had to stop')).toBeVisible();
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByText('Not sent twice')).toBeVisible();
  await expect(page.getByText('I had to stop')).toHaveCount(0);
  expect(sent).toBe(1);
});

test('an answer that never comes ends after 65 seconds, with a sentence that says what is known', async ({ page }) => {
  await page.clock.install();
  await replay(page);
  await page.route('**/api/chat', () => undefined); // no answer, and no end of the connection
  await ask(page);
  await expect(page.getByRole('button', { name: 'Stop' })).toBeVisible();
  await page.clock.runFor(60_000);
  await expect(page.getByText('The connection broke')).toHaveCount(0);
  await page.clock.runFor(6_000);
  await expect(page.getByText('The connection broke')).toBeVisible();
  await expect(page.getByText('The answer was cut off. I look what the server has done before I send anything again.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
});

test('profile: the keys for assistants stand in a list and end one by one, and the pages about the app are linked', async ({ page }) => {
  let keys = [{ id: 'aa11', made_at: '2026-12-25T06:30:00.000Z', expires_at: '2027-01-31T06:30:00.000Z' }, { id: 'bb22', made_at: '2026-12-24T06:30:00.000Z', expires_at: '2027-01-31T06:30:00.000Z' }];
  const ended: string[] = [];
  await replay(page, { '/api/auth/get-session': { session: { id: 's1', expiresAt: '2027-01-31T06:30:00.000Z' }, user: { id: 'u1', name: 'Asha', email: 'asha@example.com' } } });
  await page.addInitScript(() => localStorage.removeItem('twiggy_guest_token'));
  await page.route('**/api/tokens', (route) => route.fulfill({ json: { ok: true, keys } }));
  await page.route('**/api/tokens/*', (route) => {
    const id = route.request().url().split('/').at(-1)!;
    ended.push(`${route.request().method()} ${id}`);
    keys = keys.filter((key) => key.id !== id);
    return route.fulfill({ json: { ok: true, ended: id } });
  });
  await page.goto('/profile');
  const rows = page.locator('.keys li');
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(1)).toContainText(/Made Thu, 24 Dec,? 2026.*Valid until Sun, 31 Jan,? 2027/);
  await shoot(page, 'profile-20-keys');
  expect(await faults(page)).toEqual([]);
  await rows.nth(1).getByRole('button', { name: 'End this key' }).click();
  await expect(rows).toHaveCount(1);
  expect(ended).toEqual(['DELETE bb22']);
  await expect(page.getByText('That key has ended.')).toBeVisible();
  await rows.getByRole('button', { name: 'End this key' }).click();
  await expect(page.getByText('No key yet, so no other assistant can order for you.')).toBeVisible();
  for (const name of ['Docs', 'Safety', 'Privacy', 'Terms']) await expect(page.locator('.site-links').getByRole('link', { name })).toHaveAttribute('href', `/${name.toLowerCase()}`);
});

test('[51.08, 51.15, L4] each status that an order has reached stands there with its time', async ({ page }) => {
  // Times that no clock rule gives, so the page shows what the server sent and works nothing out.
  const history = [['PLACED', '14:02'], ['ACCEPTED', '14:09'], ['PREPARING', '14:31']].map(([status, time]) => ({ status, reached_at: new Date(`2026-12-26T${time}:00+05:30`).toISOString() }));
  await replay(page, { '/api/chat': stream({ type: 'data-order', data: order }, ...words('Your order is placed.')) });
  await page.route('**/api/orders/*/stream', (route) => route.fulfill(events(at('PREPARING', { status_history: history }))));
  await ask(page, 'yes');
  await expect(page.locator('.road li.on')).toHaveCount(3);
  await expect(page.locator('.road li.on').first()).toContainText(/\d{1,2}:\d{2}/, { timeout: 2_000 });
  await expect(page.locator('.road li').nth(1).locator('time')).toHaveText(/^(?:0?2|14):09/);
  await expect(page.locator('.road li').nth(2).locator('time')).toHaveText(/^(?:0?2|14):31/);
  await expect(page.locator('.road li').nth(3).locator('time')).toBeEmpty();
});
