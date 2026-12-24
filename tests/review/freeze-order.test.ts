import { describe, expect, it } from 'vitest';
import { addToCart, viewCart } from '@/server/cart';
import { joinGroup, openGroup, setFriendItem } from '@/server/group';
import { type Receipt } from '@/contract';
import { previewOrder } from '@/server/checkout';
import { listOrders } from '@/server/orders';
import { type Script, talk } from '../agent/fake';
import { must } from '../server/helpers';

const paneer = 'D0618';
const rice = 'D0606';
const bill: Script = [[['add_to_cart', { dish_id: paneer }]], [['preview_order']], 'Shall I place it?'];
const tryOrder: Script = [[['place_order']], 'Here is the result.'];
const orderLines = (items: Receipt['items']) => items.map(({ dish_id, name, quantity, unit_price }) => ({ dish_id, name, quantity, unit_price }));
const languages = [
  ['English', 'Kadai Paneer, please.', 'yes'],
  ['Hinglish', 'Kadai Paneer chahiye.', 'haan ji'],
  ['Hindi', 'कड़ाही पनीर दीजिए।', 'हाँ'],
  ['Telugu', 'కడాయి పనీర్ కావాలి.', 'అవును'],
] as const;

async function orderChat(group = false, budget = 3000) {
  const chat = await talk({ city: 'Bengaluru', diet: 'veg', budget });
  if (group) {
    must(await addToCart(chat.user.id, { dish_id: rice, quantity: 1, replace_cart: false }));
    const link = must(await openGroup(chat.user.id));
    const diner = must(await joinGroup(link.link_token, { name: 'Review diner', diet: 'veg', allergens: [] }));
    must(await setFriendItem(diner.friend_key, { dish_id: rice, quantity: 1 }));
  }
  return chat;
}

describe.each([false, true])('approval with group=%s', (group) => {
  it.each(languages)('%s uses the shown bill for typed approval, button and speech', async (_language, request, yes) => {
    for (const input of ['typed', 'button', 'speech'] as const) {
      const { user, send } = await orderChat(group);
      const quote = await send(request, bill);
      const shown = quote.receipt!;
      expect(shown.receipt.total).toBe(group ? 816 : 272);
      expect(must(await listOrders(user.id)).orders).toEqual([]);
      if (input === 'speech') {
        expect((await send(yes, tryOrder, undefined, true)).receipt?.receipt).toEqual(shown.receipt);
        expect(must(await listOrders(user.id)).orders).toEqual([]);
      }
      const placed = await send(input === 'typed' ? yes : 'yes', tryOrder, input === 'typed' ? undefined : shown.receipt_id);
      expect(placed.order?.items).toEqual(orderLines(shown.receipt.items));
      expect(placed.order?.total).toBe(shown.receipt.total);
      expect(must(await listOrders(user.id)).orders).toHaveLength(1);
    }
  });

  it('blocks a model attempt to place an order after a request to explain its price', async () => {
    const { user, send } = await orderChat(group);
    await send('Kadai Paneer, please.', bill);
    await send('Explain this total.', tryOrder);
    expect(must(await listOrders(user.id)).orders).toEqual([]);
  });

  it.each([
    'I am allergic to milk.', 'Mujhe doodh se allergy hai.', 'मुझे दूध से एलर्जी है।', 'పాలు వద్దు.',
  ])('rechecks the cart and order after the user says %s', async (restriction) => {
    const { user, send } = await orderChat(group);
    const shown = await send('Kadai Paneer, please.', bill);
    await send(restriction, null);
    await send('yes', tryOrder, shown.receipt?.receipt_id);
    expect(must(await listOrders(user.id)).orders).toEqual([]);
    expect(await previewOrder(user.id, {} as Parameters<typeof previewOrder>[1])).toMatchObject({
      ok: false, refusal: { code: 'ALLERGEN_CONFLICT' },
    });
  });
});

it('requires a second distinct approval for a ₹2,176 bill', async () => {
  const { user, send } = await orderChat();
  const shown = await send('Eight portions of Kadai Paneer, please.', [
    [['add_to_cart', { dish_id: paneer, quantity: 8 }]], [['preview_order']], 'Shall I place it?',
  ]);
  expect(shown.receipt?.receipt.total).toBe(2176);
  const again = await send('yes', null);
  expect(again.question?.kind).toBe('second_yes');
  expect(must(await listOrders(user.id)).orders).toEqual([]);
  expect((await send('yes', null, again.receipt?.receipt_id)).order?.total).toBe(2176);
});

it.fails('applies an explicit per-portion ceiling to the receipt and order', async () => {
  const { user, send } = await orderChat();
  const turn = await send('Kadai Paneer please, under ₹200 per portion.', bill);
  if (turn.receipt) await send('yes', null, turn.receipt.receipt_id);
  expect(must(await listOrders(user.id)).orders).toEqual([]);
});

it.fails('retires a bill for one after a question about the price for a dozen', async () => {
  const { user, send } = await orderChat();
  await send('Kadai Paneer, please.', bill);
  await send('How much is it for a dozen?', ['Twelve portions would cost ₹3,264.']);
  await send('yes', tryOrder);
  expect(must(await listOrders(user.id)).orders).toEqual([]);
});

it.fails('keeps the original quantity when the user asks only to switch dishes', async () => {
  const { user, send } = await orderChat(false, 500);
  await send('Three portions of Kadai Paneer, please.', [
    [['add_to_cart', { dish_id: paneer, quantity: 3 }]], [['preview_order']], 'Shall I place it?',
  ]);
  await send('Swap it for Jeera Rice with the same quantity.', [
    [['update_cart_item', { dish_id: paneer, quantity: 0 }]],
    [['add_to_cart', { dish_id: rice, quantity: 1 }]], [['preview_order']], 'Shall I place it?',
  ]);
  expect(must(await viewCart(user.id)).items).toMatchObject([{ dish_id: rice, quantity: 3 }]);
});
