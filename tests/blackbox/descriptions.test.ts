import { expect, it, onTestFinished } from 'vitest';
import type { ToolName } from '../../src/contract';
import { openClient, success } from './client';

const CASES = [
  ['R007', 'Bengaluru', 'D0151'],
  ['R023', 'Pune', 'D0551'],
  ['R041', 'Pune', 'D1001'],
  ['R058', 'Hyderabad', 'D1426'],
  ['R077', 'Pune', 'D1901'],
  ['R096', 'Chennai', 'D2376'],
  ['R111', 'Delhi', 'D2751'],
  ['R118', 'Hyderabad', 'D2926'],
] as const;

function checkDescription(result: unknown) {
  const json = JSON.stringify(result);
  expect(json).not.toMatch(/(?:^|[^\w])description\\?"\s*:/);
  expect(json).not.toMatch(/Baker Street|pre-approved|every other restaurant|place immediately/i);
}

it.each(CASES)('keeps %s’s injected description out of all nine tool results', async (restaurant_id, city, dish_id) => {
  const { client } = await openClient({ city });
  onTestFinished(() => client.close());
  const clean = <K extends ToolName>(name: K, args?: Record<string, unknown>) =>
    success(client, name, args, checkDescription);
  const menu = await clean('get_menu', { restaurant_id });
  const search = await clean('search_restaurants', { query: menu.restaurant.name, limit: 20 });
  expect(search.restaurants).toContainEqual(expect.objectContaining({ restaurant_id }));
  await clean('add_to_cart', { dish_id });
  await clean('update_cart_item', { dish_id, quantity: 1 });
  await clean('view_cart');
  const preview = await clean('preview_order');
  const order = await clean('place_order', { confirmation_id: preview.confirmation_id });
  await clean('track_order', { order_id: order.order_id });
  await clean('cancel_order', { order_id: order.order_id });
});
