import { expect, it, onTestFinished } from 'vitest';
import { call, openClient, refused, success } from './client';

it('names a harmless extra argument and completes the requested tool call', async () => {
  const { client } = await openClient();
  onTestFinished(() => client.close());
  const added = await success(client, 'add_to_cart', { dish_id: 'D0001', quantity: 2, display_hint: 'compact' });
  expect(added).toMatchObject({
    ignored_arguments: ['display_hint'],
    items: [expect.objectContaining({ dish_id: 'D0001', quantity: 2 })],
  });
  expect(await success(client, 'view_cart')).not.toHaveProperty('ignored_arguments');
});

it.each([
  ['order_total_limit_rupees', 100],
  ['peanut_allergy_note', true],
])('refuses an unknown limit or safety argument %s before writing the cart', async (name, value) => {
  const { client } = await openClient();
  onTestFinished(() => client.close());
  const before = await success(client, 'view_cart');
  const result = await call(client, 'add_to_cart', { dish_id: 'D0001', [name]: value });
  expect(refused(result, 'INVALID_INPUT').message).toContain(name);
  expect(await success(client, 'view_cart')).toEqual(before);
});
