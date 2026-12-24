import { expect, it } from 'vitest';
import { addToCart, viewCart } from '@/server/cart';
import { placeOrder, previewOrder } from '@/server/checkout';
import { listOrders } from '@/server/orders';
import { type Script, talk } from '../agent/fake';
import { must } from '../server/helpers';

const dosa = 'D0618';
const rice = 'D0606';
const buildBill: Script = [[['add_to_cart', { dish_id: dosa }]], [['preview_order']], 'Shall I place it?'];
const tryOrdering: Script = [[['place_order']], 'I checked the order.'];
const newChat = () => talk({ city: 'Bengaluru', diet: 'veg', allergens: ['egg'], budget: 1000 });
const preview = (userId: string) => previewOrder(userId, {} as Parameters<typeof previewOrder>[1]);
const addDosa = (userId: string, quantity = 1) => addToCart(userId, { dish_id: dosa, quantity, replace_cart: false });

it.each([
  'My allergy — dairy.',
  'Allergies: [milk].',
  'मुझे एलर्जी है: दूध।',
])('persists %s at manual checkout after the chat closes', async (request) => {
  const { user, send } = await newChat();
  must(await addDosa(user.id));
  const old = must(await preview(user.id));
  await send(request, null);
  expect(await placeOrder(user.id, old.confirmation_id)).toMatchObject({ ok: false });
  expect(await preview(user.id)).toMatchObject({ ok: false, refusal: { code: 'ALLERGEN_CONFLICT' } });
  expect(must(await listOrders(user.id)).orders).toEqual([]);
});

it.each([
  'Under ₹250 — per plate.',
  'At most ₹250/item, please.',
  'Har plate ₹250 se kam chahiye.',
])('keeps the per-portion ceiling from %s through manual checkout', async (request) => {
  const { user, send } = await newChat();
  must(await addDosa(user.id));
  const old = must(await preview(user.id));
  await send(request, null);
  expect(await placeOrder(user.id, old.confirmation_id)).toMatchObject({ ok: false });
  expect(await preview(user.id)).toMatchObject({ ok: false, refusal: { code: 'OVER_LIMIT' } });
  expect(must(await listOrders(user.id)).orders).toEqual([]);
});

it.each([
  ['What would half a dozen cost?', 'Six portions would be ₹1,632.', 'yes'],
  ['What about 3 — what would it cost？', 'Three servings come to ₹816.', 'yes'],
  ['छह प्लेट का दाम कितना है?', 'छह प्लेट ₹१६३२।', 'हाँ'],
])('will not place the original bill after quoting another quantity for %s', async (request, quote, yes) => {
  const { user, send } = await newChat();
  expect((await send('One Kadai Paneer, please.', buildBill)).receipt?.receipt.total).toBe(272);
  await send(request, [quote]);
  await send(yes, tryOrdering);
  expect(must(await listOrders(user.id)).orders).toEqual([]);
});

it.each([
  ['Switch to Jeera Rice, same number please.', false],
  ['Jeera Rice kar do — utna hi.', true],
  ['Replace it with Jeera Rice [same quantity].', false],
] as const)('keeps three and orders the displayed swap after %s', async (request, addsFirst) => {
  const { user, send } = await newChat();
  must(await addDosa(user.id, 3));
  const remove: Script = [[['update_cart_item', { dish_id: dosa, quantity: 0 }]]];
  const add: Script = [[['add_to_cart', { dish_id: rice, quantity: 1 }]]];
  const turn = await send(request, [
    ...(addsFirst ? [...add, ...remove] : [...remove, ...add]),
    [['preview_order']], 'Shall I place it?',
  ]);
  const shown = turn.receipt?.receipt;
  expect(shown?.items).toMatchObject([{ dish_id: rice, quantity: 3, unit_price: 272 }]);
  expect(shown?.total).toBe(816);
  await send('yes', null);
  const orders = must(await listOrders(user.id)).orders;
  expect(orders).toHaveLength(1);
  expect(orders[0]).toMatchObject({ total: shown?.total, items: [{ dish_id: rice, quantity: 3, unit_price: 272 }] });
});

it.each([
  'Egg fried rice only — otherwise: skip it.',
  'Egg fried rice, if available. If not, cancel the order!',
  'Egg fried rice chahiye [warna rehne do].',
])('leaves the cart empty when the user says %s', async (request) => {
  const { user, send } = await newChat();
  await send(request, [[['add_to_cart', { dish_id: rice }]], 'I checked Jeera Rice instead.']);
  expect(must(await viewCart(user.id)).items).toEqual([]);
});

it.each([
  ['Could I add Jeera Rice [Combo] from Dosa Co 25 for ₹272?', 'yes, please'],
  ['Dosa Co 25 से Jeera Rice (Combo) ₹२७२ में ले लें?', 'हाँ'],
  ['How about Jeera Rice (Combo) at 272 rupees from Dosa Co 25?', 'Yes — go ahead!'],
])('binds substitute consent to the exact variant in %s', async (offer, yes) => {
  const { user, send } = await newChat();
  await send('Egg fried rice, please.', [offer]);
  await send(yes, [
    [['add_to_cart', { dish_id: 'D0614' }]],
    [['add_to_cart', { dish_id: 'D0613' }]],
    [['preview_order']], 'Shall I place it?',
  ]);
  expect(must(await viewCart(user.id)).items).toMatchObject([{ dish_id: 'D0613', quantity: 1, unit_price: 272 }]);
  expect(must(await listOrders(user.id)).orders).toEqual([]);
});

it.fails('does not order three portions after the model says it set the cart to one', async () => {
  const { user, send } = await newChat();
  const shown = await send('Three portions of Kadai Paneer, please.', [
    [['add_to_cart', { dish_id: dosa, quantity: 3 }]],
    [['preview_order']], 'I set the cart to one serving.',
  ]);
  expect(shown.receipt?.receipt).toMatchObject({ total: 816, items: [{ quantity: 3 }] });
  await send('yes', null);
  expect(must(await listOrders(user.id)).orders).toEqual([]);
});

it.each([
  ['Yes, please.', 2],
  ['Yes — go ahead!', 4],
  ['हाँ, कर दीजिए।', 3],
] as const)('does not place an earlier chat bill with %s after another client changes its cart', async (yes, quantity) => {
  const { user, send } = await newChat();
  expect((await send('One Kadai Paneer, please.', buildBill)).receipt?.receipt.total).toBe(272);
  must(await addDosa(user.id, quantity - 1));
  await send(yes, null);
  expect(must(await listOrders(user.id)).orders).toEqual([]);
  expect(must(await viewCart(user.id)).items).toMatchObject([{ dish_id: dosa, quantity }]);
});
