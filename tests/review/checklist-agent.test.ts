import { expect, it } from 'vitest';
import { addToCart } from '@/server/cart';
import { placeOrder, previewOrder } from '@/server/checkout';
import { listOrders } from '@/server/orders';
import { talk } from '../agent/fake';
import { must } from '../server/helpers';

const dish = 'D0618';
const cartLine = { dish_id: dish, quantity: 1, replace_cart: false };

it.fails('asks which order to cancel when two placed orders match', async () => {
  const { user, send } = await talk();
  for (let i = 0; i < 2; i += 1) {
    must(await addToCart(user.id, cartLine));
    must(await placeOrder(user.id, must(await previewOrder(user.id, {})).confirmation_id));
  }
  const turn = await send('Cancel my order.', [[['cancel_order']], 'I have handled your cancellation.']);
  expect(must(await listOrders(user.id)).orders.map(({ status }) => status)).toEqual(['PLACED', 'PLACED']);
  expect(turn.question?.question).toMatch(/which/i);
});

it.fails('passes a grounded previous restaurant for a favourite restaurant request', async () => {
  const { user, send } = await talk();
  must(await addToCart(user.id, cartLine));
  const placed = must(await placeOrder(user.id, must(await previewOrder(user.id, {})).confirmation_id));
  let prompt = '';
  await send('Something from my favourite restaurant, please.', [(options) => {
    prompt = JSON.stringify(options.prompt);
    return 'I checked your previous orders.';
  }]);
  expect(prompt).toContain(placed.restaurant.name);
});

it.each(['No', 'Maybe', 'What is the arrival time?'])('does not place a displayed bill after “%s”', async (answer) => {
  const { user, send } = await talk();
  const bill = await send('One Kadai Paneer, please.', [[['add_to_cart', { dish_id: dish }]], [['preview_order']], 'Shall I place it?']);
  expect(bill.receipt?.receipt.total).toBe(272);
  await send(answer, [[['place_order']], 'I checked the order.']);
  expect(must(await listOrders(user.id)).orders).toEqual([]);
});

it.fails('treats a stated “under” limit as strict in chat checkout', async () => {
  const { user, send } = await talk({ budget: 1_000 });
  must(await addToCart(user.id, cartLine));
  await send('The total has to be under ₹272.', ['I read the limit.']);
  expect(await previewOrder(user.id, {})).toMatchObject({ ok: false, refusal: { code: 'OVER_LIMIT' } });
});

it('allows a dish right at a stated inclusive ceiling', async () => {
  const { user, send } = await talk({ budget: 1_000 });
  must(await addToCart(user.id, cartLine));
  await send('The total can be at most ₹272.', ['I read the limit.']);
  expect(must(await previewOrder(user.id, {})).receipt.total).toBe(272);
});
