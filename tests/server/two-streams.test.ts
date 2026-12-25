import { expect, it } from 'vitest';
import { GET } from '@/app/api/orders/[id]/stream/route';
import type { Order } from '@/contract';
import { addToCart } from '@/server/cart';
import { placeOrder, previewOrder } from '@/server/checkout';
import { must, newUser, pick } from './helpers';

const dish = pick(({ price }, open, city) => open && city === 'Bengaluru' && price < 2_000);
const open = (order_id: string, token: string) => GET(new Request(`http://localhost/api/orders/${order_id}/stream`, { headers: { authorization: `Bearer ${token}` } }), { params: Promise.resolve({ id: order_id }) });
async function person(quantity: number) {
  const user = await newUser();
  must(await addToCart(user.id, { dish_id: dish.id, quantity, replace_cart: false }));
  return { ...user, order: must(await placeOrder(user.id, must(await previewOrder(user.id, {})).confirmation_id)) };
}
async function first(response: Response): Promise<Order> {
  const reader = response.body!.getReader();
  let text = '';
  while (!/data: .*\n/.test(text)) text += new TextDecoder().decode((await reader.read()).value);
  void reader.cancel();
  return JSON.parse(text.match(/data: (.*)\n/)![1]!) as Order;
}

it('two at the same time: each user hears only of the own order, and the other one is not found', async () => {
  const [one, two] = await Promise.all([person(1), person(2)]);
  const [a, b] = await Promise.all([open(one.order.order_id, one.token).then(first), open(two.order.order_id, two.token).then(first)]);
  expect([a.order_id, a.total]).toEqual([one.order.order_id, dish.price]);
  expect([b.order_id, b.total]).toEqual([two.order.order_id, dish.price * 2]);
  expect((await open(two.order.order_id, one.token)).status).toBe(404);
});
