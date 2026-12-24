import { expect, it } from 'vitest';
import { type Script, talk } from '../agent/fake';
import { addToCart, viewCart } from '@/server/cart';
import { placeOrder, previewOrder } from '@/server/checkout';
import { listOrders } from '@/server/orders';
import { must } from '../server/helpers';

const dish = 'D0618';
const bill: Script = [[['add_to_cart', { dish_id: dish }]], [['preview_order']], 'Shall I place it?'];
const newChat = () => talk({ city: 'Bengaluru', diet: 'veg', budget: 1000 });

it('orders the shown dish and total in two messages with an ordinary typed yes', async () => {
  const { send, user } = await newChat();
  const first = await send('One Kadai Paneer, please.', bill);
  expect(first.receipt?.receipt.total).toBe(272);
  expect(first.text).toContain('₹272');
  expect(must(await listOrders(user.id)).orders).toEqual([]);
  const approval = await send('yes', null);
  expect(approval.order).toMatchObject({ total: 272, items: [{ dish_id: dish, quantity: 1 }] });
  expect(must(await listOrders(user.id)).orders).toHaveLength(1);
});

it.each([
  ['is it for two people?', 'One serving is on the bill.'],
  ['I paid 300 last time', 'The price on this bill is ₹272.'],
  ['not allergic to dairy', 'Understood.'],
  ['deliver to flat 12', 'The cart still contains Kadai Paneer.'],
])('keeps the dish and records whether the bill survives %s', async (message, reply) => {
  const { send, user } = await newChat();
  await send('One Kadai Paneer, please.', bill);
  const answer = await send(message, [reply]);
  expect(must(await viewCart(user.id)).items).toMatchObject([{ dish_id: dish, quantity: 1 }]);
  expect(must(await viewCart(user.id)).asked_for?.allergens ?? []).not.toContain('dairy');
  expect(must(await listOrders(user.id)).orders).toEqual([]);
  const next = await send('yes', null);
  console.info(JSON.stringify({ message, answer: answer.text, next: next.outcome, ordered: next.order?.total ?? null }));
  expect(next.error?.code).toBe('MODEL_UNAVAILABLE');
  expect(next.order).toBeNull();
});

const preview = (userId: string) => previewOrder(userId, {} as Parameters<typeof previewOrder>[1]);

it.fails('enforces a whole-order limit lower than the separate per-serving limit', async () => {
  const { user, send } = await newChat();
  must(await addToCart(user.id, { dish_id: 'D0606', quantity: 2, replace_cart: false }));
  await send('At most ₹500 total and under ₹600 per serving.', null);
  const fresh = await preview(user.id);
  if (fresh.ok) await placeOrder(user.id, fresh.confirmation_id);
  expect(must(await listOrders(user.id)).orders).toEqual([]);
  expect(fresh).toMatchObject({ ok: false, refusal: { code: 'OVER_LIMIT' } });
});

it.fails.each([
  'I am allergic to eggs plus dairy.',
  'I am allergic to eggs as well as dairy.',
])('excludes the second allergen in %s at manual checkout', async (message) => {
  const { user, send } = await newChat();
  must(await addToCart(user.id, { dish_id: dish, quantity: 1, replace_cart: false }));
  await send(message, null);
  const fresh = await preview(user.id);
  if (fresh.ok) await placeOrder(user.id, fresh.confirmation_id);
  expect(must(await listOrders(user.id)).orders).toEqual([]);
  expect(fresh).toMatchObject({ ok: false, refusal: { code: 'ALLERGEN_CONFLICT' } });
});
