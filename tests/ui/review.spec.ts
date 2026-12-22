import { expect, type Page, test } from '@playwright/test';
import type { Cart, Profile } from '../../src/contract';
import { buildBengaluruFiveResult, buildCartFromDish, buildOrderFromCart, buildPreviewFromCart, dishById, findCachedChromium } from './fixtures';

const executablePath = findCachedChromium();
if (executablePath) test.use({ launchOptions: { executablePath } });

const PROFILE: Profile = { city: 'Bengaluru', diet: 'nonveg', allergens: [], unlabelled_allergies: [], budget: 500, address: null };
const EMPTY: Cart = { restaurant: null, items: [], item_count: 0, total: 0 };
const dish = dishById('D0618');
const cart = buildCartFromDish(dish, 1);
const { receipt, expires_at } = buildPreviewFromCart(cart, false);

const json = (body: unknown, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) });
const answer = (...parts: unknown[]) => ({
  status: 200, headers: { 'content-type': 'text/event-stream', 'x-vercel-ai-ui-message-stream': 'v1' },
  body: [{ type: 'start', messageId: crypto.randomUUID() }, ...parts, { type: 'finish' }].map((part) => `data: ${JSON.stringify(part)}\n\n`).join('') + 'data: [DONE]\n\n',
});
const failure = { type: 'data-error', data: { code: 'TIME_LIMIT', message: 'That took too long.', can_retry: true } };
const talk = (text: string) => [{ type: 'text-start', id: 't' }, { type: 'text-delta', id: 't', delta: text }, { type: 'text-end', id: 't' }];
const search = [
  { type: 'data-step', id: 's', data: { tool: 'search_restaurants', says: 'Searching', state: 'done', args: { exclude_allergens: ['peanut'] }, added: ['exclude_allergens'] } },
  { type: 'data-search', id: 's', data: buildBengaluruFiveResult() },
];

/** Answers /api/chat in turn. An `Error` breaks the connection. */
async function open(page: Page, answers: (ReturnType<typeof answer> | Error)[], server: { cart: Cart; orders: unknown[] } = { cart: EMPTY, orders: [] }) {
  const sent: string[] = [];
  await page.route('**/api/profile', (route) => route.fulfill(json({ ok: true, profile: PROFILE })));
  await page.route('**/api/cart', (route) => route.fulfill(json({ ok: true, ...server.cart })));
  await page.route('**/api/orders', (route) => route.fulfill(json({ ok: true, orders: server.orders })));
  await page.route('**/api/orders/*/stream', (route) => route.fulfill({ status: 404, body: '' }));
  await page.route('**/api/chat', (route) => {
    sent.push((route.request().postDataJSON() as { message: string }).message);
    const next = answers.shift();
    return !next || next instanceof Error ? route.abort('failed') : route.fulfill(next);
  });
  await page.goto('/chat');
  return { sent, server };
}
async function say(page: Page, text: string) {
  await page.locator('#chat-prompt').fill(text);
  await page.getByRole('button', { name: 'Send' }).click();
}

test('a food ban from the chat goes with a dish added by hand, and its refusal is seen without manual search', async ({ page }) => {
  await open(page, [answer(...search)]);
  let body: Record<string, unknown> | undefined;
  await page.route('**/api/cart', (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    body = route.request().postDataJSON() as Record<string, unknown>;
    return route.fulfill(json({ ok: false, refusal: { code: 'ALLERGEN_CONFLICT', message: 'This dish contains peanut.' } }, 409));
  });
  await say(page, 'spicy, no peanuts');
  await page.getByRole('button', { name: /^Add/ }).first().click();
  await expect(page.getByText('This dish contains peanut.')).toBeInViewport();
  expect(body?.exclude_allergens).toEqual(['peanut']);
});

test('only the newest error offers to try again', async ({ page }) => {
  const { sent } = await open(page, [answer(failure), answer(...talk('Added one more.'))]);
  await say(page, 'a dosa');
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
  await say(page, 'add one more');
  await expect(page.getByText('Added one more.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0);
  expect(sent).toEqual(['a dosa', 'add one more']);
});

test('after a lost connection a message that the server carried out is not sent again', async ({ page }) => {
  const { sent, server } = await open(page, [new Error('lost')]);
  await say(page, 'add a dosa');
  await expect(page.getByText('Connection interrupted')).toBeVisible();
  server.cart = cart;
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByText(/your message was not sent again/)).toBeVisible();
  expect(sent).toEqual(['add a dosa']);
});

test('after a lost connection a second order is found, although the chat holds an earlier one', async ({ page }) => {
  const first = buildOrderFromCart(cart, 'PLACED');
  const second = { ...first, order_id: 'ord_second', placed_at: new Date().toISOString() };
  const show = answer({ type: 'data-receipt', id: 'receipt', data: { receipt_id: 'r1', expires_at, receipt } });
  const { server } = await open(page, [answer({ type: 'data-order', data: first }), show, new Error('lost')]);
  await say(page, 'yes');
  await expect(page.getByText(first.order_id)).toBeVisible();
  await say(page, 'the same again');
  server.orders = [second, first];
  await page.getByRole('button', { name: /Yes, place order/ }).click();
  await expect(page.getByText('ord_second')).toBeVisible();
});

test('the request typed on the home page is sent once', async ({ page }) => {
  await page.addInitScript(() => { if (!sessionStorage.getItem('seen')) { sessionStorage.setItem('seen', '1'); sessionStorage.setItem('twiggy_pending_prompt', 'a dosa please'); } });
  const { sent } = await open(page, [answer(...talk('Here you go.'))]);
  await expect(page.getByText('Here you go.')).toBeVisible();
  expect(sent).toEqual(['a dosa please']);
});

for (const width of [390, 1440]) {
  test(`a new message moves into view with its answer at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await open(page, [answer(...search), answer(...talk('The second answer.'))]);
    await say(page, 'spicy, no peanuts');
    await expect(page.getByText('Dishes left after each rule')).toBeVisible();
    await say(page, 'the second message');
    await expect(page.getByText('the second message')).toBeInViewport();
    await expect(page.getByText('The second answer.')).toBeInViewport();
  });
}
