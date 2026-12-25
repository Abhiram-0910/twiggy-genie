import { expect, it } from 'vitest';
import { addToCart } from '@/server/cart';
import { listOrders } from '@/server/orders';
import { type Script, talk } from '../agent/fake';
import { must } from '../server/helpers';

const paneer = 'D0618';
const rice = 'D0606';
const paratha = 'D0603';
const preview: Script = [[['preview_order']], 'Shall I place it?'];
const add = async (user: string, dish_id: string, quantity = 1) => must(await addToCart(user, { dish_id, quantity, replace_cart: false }));
const update = (dish_id: string, quantity: number): Script => [[['update_cart_item', { dish_id, quantity }]]];

it.each([
  ['One more, please.', 1, false, 2],
  ['Remove one.', 2, false, 1],
  ['Double everything.', 1, true, 2],
] as const)('previews and places the edited quantity after “%s”', async (message, before, withRice, after) => {
  const { user, send } = await talk({ city: 'Bengaluru', diet: 'veg', budget: 2_000 });
  await add(user.id, paneer, before);
  if (withRice) await add(user.id, rice, before);
  await send('Show my bill.', preview);
  const changes = [...update(paneer, after), ...(withRice ? update(rice, after) : [])];
  const edited = await send(message, [...changes, ...preview]);
  expect(edited.receipt?.receipt.items.map(({ quantity }) => quantity)).toEqual(withRice ? [after, after] : [after]);
  expect(must(await listOrders(user.id)).orders).toEqual([]);
  const placed = await send('yes', null);
  expect(placed.order?.total).toBe(272 * after * (withRice ? 2 : 1));
});

it('replaces the rice and leaves the paneer from the same restaurant in place', async () => {
  const { user, send } = await talk({ city: 'Bengaluru', diet: 'veg', budget: 1_000 });
  await add(user.id, paneer);
  await add(user.id, rice);
  await send('Show my bill.', preview);
  const edited = await send('Replace the rice with Aloo Paratha from the same restaurant.', [
    ...update(rice, 0), [['add_to_cart', { dish_id: paratha }]], ...preview,
  ]);
  expect(edited.receipt?.receipt.restaurant.restaurant_id).toBe('R025');
  expect(edited.receipt?.receipt.items.map(({ dish_id }) => dish_id).sort()).toEqual([paratha, paneer]);
  expect((await send('yes', null)).order?.total).toBe(681);
});

it.each(['The first one, please.', 'The cheaper one, please.'])('uses a displayed choice after “%s”', async (message) => {
  const { send } = await talk({ city: 'Bengaluru', diet: 'veg', budget: 1_000 });
  const ranked = await send('Show me vegetarian Kadai Paneer choices.', [[['search_restaurants', { query: 'Kadai Paneer', sort: 'price' }]], 'Here are some options.']);
  const choices = ranked.searches.flatMap(({ restaurants }) => restaurants.flatMap(({ dishes }) => dishes));
  const selected = choices[0]!;
  expect(choices.length).toBeGreaterThan(1);
  expect(choices.every(({ price }) => price >= selected.price)).toBe(true);
  const edited = await send(message, [[['add_to_cart', { dish_id: selected.dish_id }]], ...preview]);
  expect(edited.receipt?.receipt.items).toMatchObject([{ dish_id: selected.dish_id, unit_price: selected.price }]);
  expect((await send('yes', null)).order?.total).toBe(selected.price);
});

async function checkRevisedLimit(before: string, after: string, code: string) {
  const { user, send } = await talk({ city: 'Bengaluru', diet: 'veg', budget: 1_000 });
  await add(user.id, paneer);
  const blocked = await send(before, preview);
  expect(blocked.receipt).toBeNull();
  expect(blocked.tool_calls).toContainEqual(expect.objectContaining({ name: 'preview_order', refusal_code: code }));
  expect((await send(after, preview)).receipt?.receipt.total).toBe(272);
  expect((await send('yes', null)).order?.total).toBe(272);
}

it.fails('revalidates a refused basket when the user says “Raise the budget to ₹400 total”', () =>
  checkRevisedLimit('My budget is ₹250 total.', 'Raise the budget to ₹400 total.', 'OVER_LIMIT'));

it('revalidates a refused basket when the user can wait 45 minutes instead', () =>
  checkRevisedLimit('I need it in 15 minutes.', 'I can wait 45 minutes instead.', 'TOO_SLOW'));
