import { expect, it } from 'vitest';
import { viewCart } from '@/server/cart';
import { talk, type Script } from '../agent/fake';
import { must } from '../server/helpers';

const dish_id = 'D0618';
const onePaneer: Script = [
  [['add_to_cart', { dish_id, quantity: 1 }]],
  [['preview_order']],
  'Here is your bill for one Kadai Paneer.',
];

// Open, STATE.md bugs: the search then runs without a cuisine.
it.fails('keeps the named cuisine when the model submits a different one', async () => {
  const { send } = await talk();
  const turn = await send('Only Chinese food, please.', [
    [['search_restaurants', { cuisine: 'South Indian' }]],
    'These dishes match your request.',
  ]);
  expect(turn.tool_calls[0]?.args).toMatchObject({ cuisine: 'Chinese' });
  expect(turn.searches[0]?.restaurants.every(({ cuisine }) => cuisine === 'Chinese')).toBe(true);
});

it('keeps three as the total when the model treats a quantity edit as an add', async () => {
  const { user, send } = await talk({ budget: 500 });
  await send('One Kadai Paneer, please.', onePaneer);

  const turn = await send('Make it three.', [
    [['add_to_cart', { dish_id, quantity: 3 }]],
    [['preview_order']],
    'Here is the new bill.',
  ]);

  expect(must(await viewCart(user.id)).item_count).toBe(3);
  expect(turn.receipt?.receipt.total).toBe(816);
});

it('preserves the quantity when the user asks why an existing bill is over budget', async () => {
  const { user, send } = await talk({ budget: 500 });
  await send('One Kadai Paneer, please.', onePaneer);
  const three = await send('Make it three.', [
    [['update_cart_item', { dish_id, quantity: 3 }]],
    [['preview_order']],
    'Here is the new bill.',
  ]);
  expect(three.receipt?.receipt.second_question.needed).toBe(true);
  expect(three.receipt?.receipt.total).toBe(816);

  await send('Why is the total above my budget?', [
    [['update_cart_item', { dish_id, quantity: 1 }]],
    [['preview_order']],
    'This will now be under your budget.',
  ]);
  expect(must(await viewCart(user.id)).item_count).toBe(3);
});

// The frozen question classifier misses an ordinary sentence opener and a quoted count.
it.fails.each<{
  question: string;
  change: Script;
}>([
  { question: 'Do you know why the bill is so high?', change: [[['update_cart_item', { dish_id, quantity: 1 }]]] },
  { question: 'Why are there 3 dishes on this bill?', change: [
    [['update_cart_item', { dish_id, quantity: 0 }]],
    [['add_to_cart', { dish_id, quantity: 1 }]],
  ] },
])('does not cut the quantity when asked "$question"', async ({ question, change }) => {
  const { user, send } = await talk({ budget: 500 });
  const original = await send('Kadai Paneer, please.', [
    [['add_to_cart', { dish_id, quantity: 3 }]],
    [['preview_order']],
    'Say yes when I should place it.',
  ]);
  expect(original.receipt?.receipt.total).toBe(816);
  expect(original.receipt?.receipt.second_question.needed).toBe(true);
  await send(question, [...change, 'That is the quantity on the bill.']);
  expect(must(await viewCart(user.id)).items).toMatchObject([{ dish_id, quantity: 3 }]);
});
