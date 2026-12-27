import { describe, expect, it } from 'vitest';
import { keepsBill } from '@/agent/keeps-bill';
import { asksElse } from '@/agent/order-question';
import { mayLower } from '@/agent/quantity';
import type { Receipt } from '@/contract';
import { addToCart, viewCart } from '@/server/cart';
import { previewOrder } from '@/server/checkout';
import { listOrders } from '@/server/orders';
import { must } from '../server/helpers';
import { type Script, talk } from './fake';

// Faults that the code review of 24 December found in the repairs of the same evening.
const paneer = 'D0618'; // Kadai Paneer, ₹272
const toBill = (quantity = 1): Script => [[['add_to_cart', { dish_id: paneer, quantity }]], [['preview_order']], 'A rich curry.'];
const ordersOf = async (id: string) => must(await listOrders(id)).orders;
const CLOSING = 'Shall I place the order for 1 Kadai Paneer (Regular), ₹272?';

describe('a number in a question beside a bill', () => {
  const bill = { total: 816, delivery: { eta_minutes: 19 }, items: [{ quantity: 3, unit_price: 272 }] } as Receipt;
  it.each([
    ['how much is it for 2?', false], ['how much is it for two?', false], ['how long will it take for 5?', false], ['yeh do ka kitna hai?', false], ['is it 200?', false],
    ['how much is it for the 3 dishes?', true], ['is it ₹816 in total?', true], ['is the price 272 for one?', false], ['will it arrive in 19 minutes?', true], ['why is the bill for 3 dishes?', true], ['do you know how long it will take?', true],
  ])('"%s" keeps the bill: %s', (message, keeps) => expect(keepsBill(message, bill)).toBe(keeps));

  it('a yes to the price for two does not order one', async () => {
    const { user, send } = await talk({ budget: 1500 });
    await send('kadai paneer', toBill());
    expect((await send('how much is it for 2?', ['Two are ₹544.'])).text).toBe('Two are ₹544.');
    await send('yes', ['Shall I make it two?']);
    expect(await ordersOf(user.id)).toEqual([]);
  });
});

it('the full name of a dish with its size is no other wish', () => {
  const bill = { total: 343, items: [{ name: 'Mysore Masala Dosa (Regular)', quantity: 1 }, { name: 'Lassi (Large) (Friend 1)', quantity: 1 }] };
  expect(asksElse('Shall I place the order for Mysore Masala Dosa (Regular)?', bill)).toBe(false);
  expect(asksElse('Shall I order the Mysore Masala Dosa and the Lassi (Large)?', bill)).toBe(false);
  expect(asksElse('Shall I order the Mysore Masala Dosa (Large)?', { ...bill, items: bill.items.slice(0, 1) })).toBe(true);
  expect(asksElse('Shall I place the order (with a kheer)?', bill)).toBe(true);
});

it('"remove a biryani" may take one away from a cart above the budget', async () => {
  expect(mayLower('remove a biryani')).toBe(true);
  expect(mayLower('take away an uttapam')).toBe(true);
  expect(mayLower('remove a bit of the chilli')).toBe(false);
  const { user, send } = await talk({ budget: 300 });
  await send('2 kadai paneer', toBill(2));
  await send('remove a kadai paneer', [[['update_cart_item', { dish_id: paneer, quantity: 1 }]], [['preview_order']], 'One now.']);
  expect(must(await viewCart(user.id)).item_count).toBe(1);
});

it('an answer that is only the question about the order is no error', async () => {
  const { user, send } = await talk({ budget: 1500 });
  await send('kadai paneer', toBill());
  expect(await send('thanks', ['Shall I place the order for ₹272?'])).toMatchObject({ error: null, text: CLOSING });
  expect(await send('yes', null)).toMatchObject({ outcome: 'receipt' });
  expect(await send('yes', null)).toMatchObject({ outcome: 'ordered' });
  expect(await ordersOf(user.id)).toHaveLength(1);
});

it('the same limit named again counts for the bigger cart, also at the checkout by hand', async () => {
  const { user, send } = await talk({ budget: 1500 });
  await send('kadai paneer under 300', toBill());
  must(await addToCart(user.id, { dish_id: paneer, quantity: 1, replace_cart: false }));
  expect(await previewOrder(user.id, {} as Parameters<typeof previewOrder>[1])).toMatchObject({ ok: true });
  await send('keep it under 300', ['Then only one fits.']);
  expect(await previewOrder(user.id, {} as Parameters<typeof previewOrder>[1])).toMatchObject({ ok: false, refusal: { code: 'OVER_LIMIT' } });
});
