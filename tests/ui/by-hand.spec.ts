import { expect, type Page, test } from '@playwright/test';
import { buildCartFromDish, buildPreviewFromCart, catalog, dishById } from './fixtures';
import { recorded, replay, setup, stream } from './helpers';

// Taken over from Antigravity (C1, C1b), with more ways to change a cart by hand. Genie's sentence is about money, so it must
// name the number of dishes and the total of the bill that stands beside it, and no bill when there is none.
test.use({ ...setup, viewport: { width: 1536, height: 775 } });

const dish = dishById('D0618'); // Kadai Paneer, ₹272
const otherDish = catalog.dishes.find((d) => d.restaurant_id === dish.restaurant_id && d.id !== dish.id)!;
const rupees = (amount: number) => `₹${amount.toLocaleString('en-IN')}`;
const sheet = (page: Page) => page.locator('.sheet');
const says = (page: Page) => page.locator('.stage .it');
const yesButton = (page: Page) => sheet(page).getByRole('button', { name: /^Yes, order for/ });

const one = buildCartFromDish(dish, 1);
/** Genie has shown a bill for one dish. */
const genie = (rules?: object) => stream(
  ...(rules ? [{ type: 'data-rules', id: 'rules', data: rules }] : []),
  { type: 'data-cart', id: 'cart', data: one },
  { type: 'data-receipt', data: { receipt_id: 'r1', expires_at: buildPreviewFromCart(one).expires_at, receipt: buildPreviewFromCart(one).receipt } },
  { type: 'text-start', id: 't' }, { type: 'text-delta', id: 't', delta: `I picked 1 x ${dish.name} for ₹${dish.price}.` }, { type: 'text-end', id: 't' },
);
async function askGenie(page: Page) {
  await page.goto('/order');
  await page.locator('textarea').fill('kadai paneer');
  await page.locator('.say form button[type=submit]').click();
  await expect(yesButton(page)).toBeEnabled();
}

test('real server, C1: after "Show the bill for everyone" the sentence has the dishes and the total of that bill', async ({ page, request }) => {
  const { token } = await (await request.post('/api/eval/token', { data: { city: 'Bengaluru', diet: 'nonveg', allergens: [], budget: 5000 } })).json() as { token: string };
  const headers = { authorization: `Bearer ${token}` };
  await request.post('/api/cart', { headers, data: { dish_id: dish.id, quantity: 1 } });
  const { link_token } = await (await request.post('/api/group', { headers })).json() as { link_token: string };
  const { friend_key } = await (await request.post('/api/group/join', { headers: { authorization: `Bearer ${link_token}` }, data: { name: 'Ravi', diet: 'nonveg', allergens: [] } })).json() as { friend_key: string };
  await request.put('/api/group/friend/items', { headers: { authorization: `Bearer ${friend_key}` }, data: { dish_id: otherDish.id, quantity: 2 } });
  await page.addInitScript((key) => localStorage.setItem('twiggy_guest_token', key), token);
  await page.route('**/api/chat', (route) => route.fulfill({ headers: { 'content-type': 'text/event-stream', 'x-vercel-ai-ui-message-stream': 'v1' }, body: genie() }));
  await page.goto('/order');
  await page.locator('textarea').fill('kadai paneer');
  await page.locator('.say form button[type=submit]').click();
  await expect(says(page)).toContainText(rupees(dish.price));

  await page.getByRole('link', { name: 'Group' }).click();
  await page.getByRole('button', { name: 'Show the bill for everyone' }).click();
  const total = rupees(dish.price + 2 * otherDish.price);
  await expect(yesButton(page)).toContainText(total);
  await expect(says(page)).toContainText(`3 dishes, ${total} in all.`);
  await expect(says(page)).not.toContainText('I picked');
});

test('C1b: when the new bill is refused, the sentence says so with the reason and claims no bill', async ({ page }) => {
  const rules = { ...(recorded.profile as { rules: object }).rules, asked_for: null, limits: { max_total: 300, whole_order: true } };
  await replay(page, {
    '/api/chat': genie(rules),
    'PATCH /api/cart': { ok: true, ...buildCartFromDish(dish, 2) },
    '/api/orders/preview': { ok: false, refusal: { code: 'OVER_LIMIT', message: 'Total 544 rupees, above your limit of 300.' } },
  });
  await askGenie(page);
  await sheet(page).getByRole('button', { name: /^One more/ }).click();
  await expect(says(page)).toHaveText(`2 ${dish.name} now. There is no new bill: Total 544 rupees, above your limit of 300.`);
  // Once for the eye. The line for screen readers (.vh) says it too (D380).
  await expect(page.getByText('Total 544 rupees, above your limit of 300.').and(page.locator(':not(.vh)'))).toHaveCount(1);
  await expect(yesButton(page)).toHaveCount(0);
});

const addAnother = (page: Page) => page.locator('.card .add:not(.in)').first().click();

test('a dish added by hand: the sentence counts what the new bill counts', async ({ page }) => {
  const line = buildCartFromDish(otherDish, 1).items[0]!;
  const both = { ...one, items: [one.items[0]!, line], item_count: 2, total: one.total + line.line_total };
  await replay(page, { 'POST /api/cart': { ok: true, ...both }, '/api/orders/preview': { ok: true, ...buildPreviewFromCart(both) } });
  await askGenie(page);
  await addAnother(page);
  await expect(says(page)).toContainText(`2 dishes, ${rupees(both.total)} in all.`);
  await expect(yesButton(page)).toContainText(rupees(both.total));
});

test('a refused dish does not bring back the sentence of an older bill', async ({ page }) => {
  await replay(page, { 'POST /api/cart': { ok: false, refusal: { code: 'ALLERGEN_CONFLICT', message: 'Contains peanut.' } } });
  await askGenie(page);
  await sheet(page).getByRole('button', { name: /^One more/ }).click();
  await expect(says(page)).toContainText('3 dishes, ₹276 in all.');
  await addAnother(page);
  await expect(page.getByText('Contains peanut.')).toBeVisible();
  await expect(says(page)).not.toContainText('I picked');
  await expect(says(page)).not.toContainText('The bill');
});

const two = buildPreviewFromCart(buildCartFromDish(dish, 2));
const newest = () => ({ ...recorded.order, total: two.receipt.total, restaurant: two.receipt.restaurant, items: two.receipt.items, placed_at: new Date().toISOString() });
/** `orders` is what the server says about the orders of this person. A yes gets no answer. */
async function yesWithoutAnswer(page: Page, orders: () => object[]) {
  await replay(page, { '/api/chat': genie(), '/api/orders/preview': { ok: true, ...two }, 'PATCH /api/cart': { ok: true, ...buildCartFromDish(dish, 2) } });
  await page.route('**/api/orders', (route) => (
    route.request().method() === 'POST' ? route.abort() : route.fulfill({ json: { ok: true, orders: orders() } })
  ));
  await askGenie(page);
  await sheet(page).getByRole('button', { name: /^One more/ }).click();
  await yesButton(page).click();
  await expect(page.getByText('I cannot say if it went through')).toBeVisible();
  await expect(yesButton(page)).toHaveCount(0);
}
const FOUND = 'This order went through although the answer was cut off.';

test('no answer to a yes by hand: the page never says "try again", and an order that went through is found', async ({ page }) => {
  let wentThrough = false;
  await yesWithoutAnswer(page, () => (wentThrough ? [newest()] : []));
  wentThrough = true; // the page looks again after 5 seconds
  await expect(page.getByText(FOUND)).toBeVisible({ timeout: 10_000 });
  await expect(page.getByText('I cannot say if it went through')).toHaveCount(0);
  await expect(page.locator('.checks li').first()).toBeAttached(); // its bill came along, folded
});

test('no answer to a yes by hand: an order from before the page was opened is not taken for the new one', async ({ page }) => {
  await yesWithoutAnswer(page, () => [newest()]);
  await page.waitForTimeout(6_000); // the second look comes after 5 seconds
  await expect(page.getByText(FOUND)).toHaveCount(0);
  await expect(page.getByText('I cannot say if it went through')).toBeVisible();
});

test('no answer to a dish that was added: the page does not say "try again" alone, and shows the cart as it is', async ({ page }) => {
  let added = false;
  await replay(page, { '/api/chat': genie() });
  await askGenie(page);
  await page.route('**/api/cart', (route) => {
    if (route.request().method() === 'GET') return route.fulfill({ json: { ok: true, ...buildCartFromDish(dish, added ? 2 : 1) } });
    added = true;
    return route.abort();
  });
  await sheet(page).getByRole('button', { name: /^One more/ }).click();
  await expect(page.getByText('look if it was done')).toBeVisible();
  await expect(sheet(page).locator('.qty').first()).toContainText('2');
});
