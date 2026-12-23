import { describe, expect, it } from 'vitest';
import { readCuisines } from '@/agent/cuisines';
import { mayLower, readQuantity } from '@/agent/quantity';
import { viewCart } from '@/server/cart';
import { listOrders } from '@/server/orders';
import { must } from '../../server/helpers';
import { talk } from '../../agent/fake';

const spicy = 'D0618'; // Kadai Paneer, ₹272, Bengaluru
const receiptOf = [[['add_to_cart', { dish_id: spicy }]], [['preview_order']], 'Shall I place it?'] as never;
const set = (quantity: number) => ['update_cart_item', { dish_id: spicy, quantity }];

describe('Part A: money and food review', () => {
  it('A1: a yes to a clarifying question asked alongside a preview must not immediately place the old receipt', async () => {
    const { user, send } = await talk({ budget: 5000 });
    await send('kadai paneer please', [
      [['add_to_cart', { dish_id: spicy }], ['preview_order']],
      [['ask_user', { question: 'Should I add a dessert too?', options: ['Yes', 'No'] }]],
    ]);
    // User answers "yes" to adding dessert, not to placing the order without dessert.
    await send('yes', ['Adding dessert.']);
    expect(must(await listOrders(user.id)).orders).toHaveLength(0);
  });

  it('A2: "make it 10 cheaper" must not rewrite cart quantity to 10', async () => {
    const { user, send } = await talk({ budget: 5000 });
    await send('kadai paneer please', receiptOf);
    await send('make it 10 cheaper', [[set(1)], [['preview_order']], 'Shall I place it?'] as never);
    expect(must(await viewCart(user.id)).item_count).toBe(1);
    expect(readQuantity('make it 10 cheaper')).toBeUndefined();
  });

  it('A2: "less spicy" must not trigger mayLower and "or" must not drop a named quantity', () => {
    expect(mayLower('3 dosas, less spicy')).toBe(false);
    expect(readQuantity('make it 3, or swap to dosa')).toBe(3);
  });

  it('A2: removing and re-adding a dish must not bypass KEEP_QUANTITY when over budget', async () => {
    const { user, send } = await talk({ budget: 500 });
    await send('kadai paneer please', receiptOf);
    await send('make it three', [
      [set(3)],
      [['preview_order']],
      [set(0)],
      [['add_to_cart', { dish_id: spicy, quantity: 1 }]],
      [['preview_order']],
      'Lowered to 1 to fit budget.',
    ] as never);
    expect(must(await viewCart(user.id)).item_count).toBe(3);
  });

  it('A3: plural "biryanis" must not be dropped from search_restaurants', async () => {
    const { send } = await talk({ city: 'Hyderabad', budget: 5000 });
    const turn = await send('two chicken biryanis please', [[['search_restaurants', { cuisine: 'Biryani', query: 'chicken biryani' }]], 'Here.'] as never);
    expect(turn.tool_calls[0]!.args.cuisine).toBe('Biryani');
    expect(readCuisines('order 10 paneer biryanis for the office')).toEqual(['Biryani']);
  });

  const dessert = [
    [['add_to_cart', { dish_id: spicy }], ['preview_order']],
    [['ask_user', { question: 'Should I add a dessert too?', options: ['Yes', 'No'] }]],
  ] as never;

  it.each([false, true])('A1: the model cannot order on a yes to that question, spoken: %s', async (spoken) => {
    const { user, send } = await talk({ budget: 5000 });
    await send('kadai paneer please', dessert);
    const answer = await send('yes', [[['place_order']], 'Which dessert would you like'] as never, undefined, spoken);
    expect(answer.tool_calls).toMatchObject([{ name: 'place_order', ok: false }]);
    expect(must(await listOrders(user.id)).orders).toHaveLength(0);
  });

  it('A1: the button of the bill beside that question orders it', async () => {
    const { send } = await talk({ budget: 5000 });
    const shown = await send('kadai paneer please', dessert);
    expect(await send('Yes', [], shown.receipt!.receipt_id)).toMatchObject({ outcome: 'ordered' });
  });

  it.each(['make it 7 pm', 'make it 10 bucks less', 'make it 20 percent cheaper', 'make it 50 off'])('A2: "%s" names no quantity', (message) => {
    expect(readQuantity(message)).toBeUndefined();
  });

  it('A2: a dish that was taken out comes back with fewer when the user asked for fewer', async () => {
    const { user, send } = await talk({ budget: 500 });
    await send('kadai paneer please', receiptOf);
    await send('make it three', [[set(3)], [['preview_order']], 'Shall I?'] as never);
    await send('as many as fit my budget', [[['preview_order']], [set(0)], [['add_to_cart', { dish_id: spicy, quantity: 1 }]], [['preview_order']], 'Shall I?'] as never);
    expect(must(await viewCart(user.id)).item_count).toBe(1);
  });
});
