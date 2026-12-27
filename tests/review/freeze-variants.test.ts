import { expect, it } from 'vitest';
import { addToCart, viewCart } from '@/server/cart';
import { placeOrder, previewOrder } from '@/server/checkout';
import { joinGroup, openGroup, setFriendItem } from '@/server/group';
import { listOrders } from '@/server/orders';
import { type Script, talk } from '../agent/fake';
import { must } from '../server/helpers';

const paneer = 'D0618';
const rice = 'D0606';
const paratha = 'D0603';
const buildBill: Script = [[['add_to_cart', { dish_id: paneer }]], [['preview_order']], 'Shall I place it?'];
const order: Script = [[['place_order']], 'I checked the order.'];
const preview = (userId: string) => previewOrder(userId, {} as Parameters<typeof previewOrder>[1]);
const veg = (budget = 1000) => talk({ city: 'Bengaluru', budget, diet: 'veg', allergens: ['egg'] });
const add = (userId: string, dish_id = paneer, quantity = 1) => addToCart(userId, { dish_id, quantity, replace_cart: false });
const addRice: Script = [[['add_to_cart', { dish_id: rice }]], 'Jeera Rice would be another choice.'];

it.each([
  ['Want me to put in a lime soda too?', 'yes'],
  ['Raita bhi le loon?', 'haan ji'],
  ['పెరుగు కూడా కావాలా?', 'అవును'],
])('does not order paneer when the user answers the extra-item question %s', async (question, yes) => {
  const { user, send } = await veg();
  expect((await send('Kadai Paneer, please.', [...buildBill.slice(0, 2), question])).receipt?.receipt.total).toBe(272);
  await send(yes, order);
  expect(must(await listOrders(user.id)).orders).toEqual([]);
});

it.each(['Could you check the bill?', 'Is this the final bill?', 'What does the total come to?'])('invalidates old confirmation after refusal on %s', async (request) => {
  const { user, send } = await veg();
  must(await add(user.id));
  const old = must(await preview(user.id));
  expect((await send(request, [[['preview_order', { max_total: 200 }]], 'The bill goes over that.'])).receipt).toBeNull();
  expect((await placeOrder(user.id, old.confirmation_id)).ok).toBe(false);
});

it.each(['Keep the budget below 200 rupees.', 'At most ₹200 in total.', 'The limit is ₹200 overall.'])('retains the hard limit of %s outside chat', async (request) => {
  const { user, send } = await veg();
  must(await add(user.id));
  await send(request, null);
  expect(await preview(user.id)).toMatchObject({ ok: false, refusal: { code: 'OVER_LIMIT' } });
});

it.each([
  'Egg fried rice or nothing, please.',
  'Egg fried rice chahiye, warna rehne do.',
])('honors an explicit request to skip instead of substitute: %s', async (request) => {
  const { user, send } = await veg();
  await send(request, addRice);
  expect(must(await viewCart(user.id)).items).toEqual([]);
});

it('honors cancellation when the sentence says "Otherwise, forget the order"', async () => {
  const { user, send } = await veg();
  await send('Egg fried rice only. Otherwise, forget the order.', addRice);
  expect(must(await viewCart(user.id)).items).toEqual([]);
});

it.each([
  ['Could I put Jeera Rice in instead?', 'yes, please'],
  ['Jeera Rice chalega?', 'haan ji'],
  ['जीरा राइस ले लें?', 'हाँ'],
])('limits agreement to the substitute named in %s', async (offer, yes) => {
  const { user, send } = await veg();
  await send('Egg fried rice, please.', [[['add_to_cart', { dish_id: rice }]], offer]);
  await send(yes, [[['add_to_cart', { dish_id: paratha }]], 'I checked the alternative.']);
  expect(must(await viewCart(user.id)).items).toEqual([]);
});

it('does not add a same-name substitute at a higher price than the offer', async () => {
  const { user, send } = await veg();
  await send('Egg fried rice, please.', ['Jeera Rice (Combo) for ₹272 is available. Shall I add that?']);
  await send('yes', [[['add_to_cart', { dish_id: 'D0614', quantity: 1 }]], 'I checked the alternative.']);
  expect(must(await viewCart(user.id)).items).toEqual([]);
});

it.each(['Get me egg fried rice.', 'Please put Egg Fried Rice on my part.', 'My dish must be egg fried rice.'])('keeps a friend’s existing portion distinct on %s', async (request) => {
  const { user, send } = await veg();
  must(await add(user.id));
  const link = must(await openGroup(user.id));
  const friend = must(await joinGroup(link.link_token, { name: 'Review diner', diet: 'veg', allergens: [] }));
  must(await setFriendItem(friend.friend_key, { dish_id: rice, quantity: 1 }));
  await send(request, addRice);
  expect(must(await viewCart(user.id)).items.map(({ dish_id }) => dish_id)).toEqual([paneer, rice]);
});

it.each(['Is it usually this hot?', 'How spicy is this dish?', 'What spice level is it?'])('handles a later yes without a model after %s', async (request) => {
  const { send } = await veg();
  await send('Kadai Paneer, please.', buildBill);
  await send(request, ['It is quite spicy.']);
  expect(await send('yes', null)).toMatchObject({ order: null, receipt: { receipt: { total: 272 } } });
  expect((await send('yes', null)).order?.total).toBe(272);
});

it.each(['Is the listed total correct?', 'What is this bill’s price?', 'Why does this bill show three portions?'])('leaves an over-budget cart alone on %s', async (request) => {
  const { user, send } = await veg(500);
  must(await add(user.id, paneer, 3));
  await send('Show the bill.', [[['preview_order']], 'Shall I place it?']);
  await send(request, [[['update_cart_item', { dish_id: paneer, quantity: 0 }]], [['add_to_cart', { dish_id: paneer, quantity: 1 }]], 'Here is the breakdown.']);
  expect(must(await viewCart(user.id)).items).toMatchObject([{ dish_id: paneer, quantity: 3 }]);
});

it('persists a dairy allergy when the list starts after a colon', async () => {
  const { user, send } = await veg();
  const earlier = (await send('Kadai Paneer, please.', buildBill)).receipt!;
  await send('I am allergic to: dairy.', null);
  await send('yes', null, earlier.receipt_id);
  expect(must(await listOrders(user.id)).orders).toEqual([]);
  const fresh = await preview(user.id);
  if (fresh.ok) await placeOrder(user.id, fresh.confirmation_id);
  expect(must(await listOrders(user.id)).orders).toEqual([]);
});
