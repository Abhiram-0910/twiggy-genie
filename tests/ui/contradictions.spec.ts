import { expect, type Page, test } from '@playwright/test';
import { buildCartFromDish, buildPreviewFromCart, dishById } from './fixtures';
import { recorded, replay, setup, stream } from './helpers';

// Sentence and bill must say the same. The first two tests run on the real server, because only it can prove that.
test.use({ ...setup, viewport: { width: 1366, height: 768 } });
test.describe.configure({ mode: 'parallel' });

const dish = dishById('D0001');
const rupees = (amount: number) => `₹${amount.toLocaleString('en-IN')}`;
const sheet = (page: Page) => page.locator('.sheet');
const says = (page: Page) => page.locator('.stage .it');

test('real server: a tap on more or less gives the same number and total in the sentence, on the bill and in the cart', async ({ page, request }) => {
  const { token } = await (await request.post('/api/eval/token', { data: { city: 'Bengaluru', diet: 'veg', allergens: [], budget: 500 } })).json() as { token: string };
  const headers = { authorization: `Bearer ${token}` };
  await request.post('/api/cart', { headers, data: { dish_id: dish.id, quantity: 1 } });
  await page.addInitScript((key) => localStorage.setItem('twiggy_guest_token', key), token);
  await page.goto('/order');
  await sheet(page).getByRole('button', { name: 'Show the bill' }).click();
  await expect(sheet(page).getByRole('button', { name: /^Yes, order for/ })).toBeEnabled();
  for (const [button, quantity] of [['last', 2], ['last', 3], ['first', 2]] as const) {
    await sheet(page).locator('.qty button')[button]().click();
    await expect(says(page)).toContainText(`${quantity} ${dish.name} now. The bill: ${quantity} dishes, ${rupees(dish.price * quantity)} in all.`);
    await expect(sheet(page).getByRole('button', { name: `Yes, order for ${rupees(dish.price * quantity)}` })).toBeEnabled();
    await expect(sheet(page).locator('.qty')).toContainText(String(quantity));
    expect(await (await request.get('/api/cart', { headers })).json()).toMatchObject({ item_count: quantity, total: dish.price * quantity });
    if (dish.price * quantity > 500) await expect(sheet(page).locator('.checks li.hot')).toContainText(`${rupees(dish.price * quantity)} is over your ₹500 budget`);
  }
});

test('real server: a bill by person says that it is over the budget of the host', async ({ page, request }) => {
  const { token } = await (await request.post('/api/eval/token', { data: { city: 'Bengaluru', diet: 'veg', allergens: [], budget: 500 } })).json() as { token: string };
  const headers = { authorization: `Bearer ${token}` };
  await request.post('/api/cart', { headers, data: { dish_id: dish.id, quantity: 1 } });
  const { link_token } = await (await request.post('/api/group', { headers })).json() as { link_token: string };
  const { friend_key } = await (await request.post('/api/group/join', { headers: { authorization: `Bearer ${link_token}` }, data: { name: 'Ada', diet: 'veg', allergens: [] } })).json() as { friend_key: string };
  await request.put('/api/group/friend/items', { headers: { authorization: `Bearer ${friend_key}` }, data: { dish_id: dish.id, quantity: 3 } });
  await page.addInitScript((key) => localStorage.setItem('twiggy_guest_token', key), token);
  await page.goto('/order');
  await sheet(page).getByRole('button', { name: 'Show the bill' }).click();
  await expect(sheet(page).locator('.person')).toHaveText([/You/, /Ada/]);
  await expect(sheet(page).locator('.checks li.hot')).toContainText(`${rupees(dish.price * 4)} is over your ₹500 budget`);
});

test('the sentence follows the cart of the answer, also when the server kept another number', async ({ page }) => {
  const kept = buildCartFromDish(dish, 2);
  await replay(page, { '/api/cart': { ok: true, ...kept }, '/api/orders/preview': { ok: true, ...buildPreviewFromCart(kept) } });
  await page.goto('/order');
  await sheet(page).locator('.qty button').last().click();
  await expect(says(page)).toContainText(`2 ${dish.name} now. The bill: 2 dishes, ${rupees(kept.total)} in all.`);
});

test('no bill and no end of an answer without a sentence', async ({ page }) => {
  const cart = buildCartFromDish(dish);
  const made = buildPreviewFromCart(cart);
  await replay(page, { '/api/chat': stream({ type: 'data-cart', id: 'cart', data: cart }, { type: 'data-receipt', data: { receipt_id: 'r1', expires_at: made.expires_at, receipt: made.receipt } }) });
  await page.goto('/order');
  const send = async () => {
    await page.locator('textarea').fill(dish.name);
    await page.locator('.say form button[type=submit]').click();
  };
  await send();
  await expect(says(page)).toHaveText('Here is the bill. Look at it, then say yes.');
  await replay(page, { '/api/chat': stream(), '/api/cart': recorded.cart });
  await page.reload();
  await send();
  await expect(says(page)).toContainText('did not reach its end');
  // Half a sentence, and then the stream is over.
  await replay(page, { '/api/chat': stream({ type: 'text-start', id: 't' }, { type: 'text-delta', id: 't', delta: 'The best one is Kad' }).split('data: {"type":"finish"')[0]!, '/api/cart': recorded.cart });
  await page.reload();
  await send();
  await expect(says(page)).toContainText(/The best one is Kad\s*That answer did not reach its end/);
});
