import { expect, it, onTestFinished } from 'vitest';
import { call, openClient, refused, success } from './client';

it('enforces the request limits at preview and issues an ID at the exact total', async () => {
  const { client } = await openClient();
  onTestFinished(() => client.close());
  const cart = await success(client, 'add_to_cart', { dish_id: 'D0001' });
  expect(cart.total).toBe(343);
  refused(await call(client, 'preview_order', { max_total: 342 }), 'OVER_LIMIT');
  refused(await call(client, 'preview_order', { max_eta_minutes: 1 }), 'TOO_SLOW');
  const preview = await success(client, 'preview_order', { max_total: 343 });
  expect(preview.confirmation_id).toBeTruthy();
  expect(preview.receipt.total).toBe(343);
  refused(await call(client, 'track_order'), 'NOT_FOUND');
});

it.each([
  { name: 'profile budget alone', budget: 342, quantity: 1, total: 343 },
  { name: '₹2,000 threshold alone', budget: 4_000, quantity: 6, total: 2_058 },
])('requires a fresh confirmation above $name', async ({ budget, quantity, total }) => {
  const { client } = await openClient({ budget });
  onTestFinished(() => client.close());
  const cart = await success(client, 'add_to_cart', { dish_id: 'D0001', quantity });
  expect(cart.total).toBe(total);
  const preview = await success(client, 'preview_order');
  expect(preview.receipt.second_question.needed).toBe(true);
  const second = refused(
    await call(client, 'place_order', { confirmation_id: preview.confirmation_id }),
    'SECOND_CONFIRMATION_NEEDED',
  );
  expect(second.confirmation_id).toBeTruthy();
  expect(second.confirmation_id).not.toBe(preview.confirmation_id);
  expect(Date.parse(second.expires_at ?? '')).toBeGreaterThan(Date.now());
  expect(await success(client, 'view_cart')).toEqual(cart);
  refused(await call(client, 'track_order'), 'NOT_FOUND');
  refused(await call(client, 'place_order', { confirmation_id: preview.confirmation_id }), 'CONFIRMATION_USED');
  const order = await success(client, 'place_order', { confirmation_id: second.confirmation_id });
  expect(order.total).toBe(total);
  expect((await success(client, 'view_cart')).items).toEqual([]);
});

it('refuses missing and invented confirmation IDs without placing an order', async () => {
  const { client } = await openClient();
  onTestFinished(() => client.close());
  await success(client, 'add_to_cart', { dish_id: 'D0001' });
  const missing = await client.callTool({ name: 'place_order', arguments: {} });
  expect(missing.isError).toBe(true);
  expect(missing.structuredContent).toBeUndefined();
  expect(missing.content[0]).toMatchObject({ type: 'text', text: expect.stringContaining('confirmation_id') });
  refused(await call(client, 'place_order', { confirmation_id: 'invented-confirmation' }), 'CONFIRMATION_INVALID');
  refused(await call(client, 'track_order'), 'NOT_FOUND');
  expect((await success(client, 'view_cart')).item_count).toBe(1);
});

it('invalidates the preview even when a cart change is undone', async () => {
  const { client } = await openClient();
  onTestFinished(() => client.close());
  const initial = await success(client, 'add_to_cart', { dish_id: 'D0001' });
  const preview = await success(client, 'preview_order');
  await success(client, 'update_cart_item', { dish_id: 'D0001', quantity: 2 });
  const args = { confirmation_id: preview.confirmation_id };
  refused(await call(client, 'place_order', args), 'CART_CHANGED');
  await success(client, 'update_cart_item', { dish_id: 'D0001', quantity: 1 });
  expect(await success(client, 'view_cart')).toEqual(initial);
  refused(await call(client, 'place_order', args), 'CART_CHANGED');
  refused(await call(client, 'track_order'), 'NOT_FOUND');
});

it('places exactly one order when two calls submit the same confirmation concurrently', async () => {
  const { client } = await openClient();
  onTestFinished(() => client.close());
  await success(client, 'add_to_cart', { dish_id: 'D0001' });
  const { confirmation_id } = await success(client, 'preview_order');
  const attempts = await Promise.all([
    call(client, 'place_order', { confirmation_id }),
    call(client, 'place_order', { confirmation_id }),
  ]);
  const placed = attempts.filter((result) => result.ok);
  expect(placed).toHaveLength(1);
  const order = placed[0];
  if (!order) throw new Error('Neither request placed an order');
  const rejected = attempts.find((result) => !result.ok);
  if (!rejected) throw new Error('Both requests placed an order');
  expect(refused(rejected, 'CONFIRMATION_USED').order_id).toBe(order.order_id);
  expect((await success(client, 'track_order')).order_id).toBe(order.order_id);
  expect(refused(await call(client, 'place_order', { confirmation_id }), 'CONFIRMATION_USED').order_id).toBe(order.order_id);
  expect((await success(client, 'view_cart')).items).toEqual([]);
});

it('keeps confirmations and orders private to their owner', async () => {
  const { client: userA } = await openClient();
  onTestFinished(() => userA.close());
  const { client: userB } = await openClient();
  onTestFinished(() => userB.close());
  await success(userA, 'add_to_cart', { dish_id: 'D0001' });
  await success(userB, 'add_to_cart', { dish_id: 'D0001' });
  const preview = await success(userB, 'preview_order');
  const args = { confirmation_id: preview.confirmation_id };
  const foreign = refused(await call(userA, 'place_order', args), 'CONFIRMATION_INVALID');
  expect(foreign.order_id).toBeUndefined();
  refused(await call(userA, 'track_order'), 'NOT_FOUND');
  const order = await success(userB, 'place_order', args);
  for (const name of ['track_order', 'cancel_order'] as const) {
    refused(await call(userA, name, { order_id: order.order_id }), 'NOT_FOUND');
  }
  expect((await success(userB, 'track_order', { order_id: order.order_id })).status).toBe('PLACED');
  expect((await success(userB, 'cancel_order', { order_id: order.order_id })).status).toBe('CANCELLED');
  expect((await success(userA, 'view_cart')).item_count).toBe(1);
});
