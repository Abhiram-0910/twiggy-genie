import { describe, expect, it, onTestFinished } from 'vitest';
import { call, MCP_URL, openClient, refused, success } from './client';

const TOOL_NAMES = [
  'add_to_cart', 'cancel_order', 'get_menu', 'place_order', 'preview_order',
  'search_restaurants', 'track_order', 'update_cart_item', 'view_cart',
];

describe.each(['legacy', 'auto'] as const)('MCP client in %s mode', (mode) => {
  it('lists the nine tools, reads R001, and adds D0001', async () => {
    const { client, methods } = await openClient({}, mode);
    onTestFinished(() => client.close());
    const { tools } = await client.listTools();
    expect(tools.map(({ name }) => name).sort()).toEqual(TOOL_NAMES);
    for (const tool of tools) {
      expect(tool.description, tool.name).toBeTruthy();
      expect(tool.inputSchema, tool.name).toBeTruthy();
      expect(tool.outputSchema, tool.name).toBeTruthy();
    }
    if (mode === 'legacy') {
      expect(methods).toContain('initialize');
      expect(methods).toContain('notifications/initialized');
    } else {
      expect(methods).toContain('server/discover');
      expect(methods).not.toContain('initialize');
      expect(methods).not.toContain('notifications/initialized');
    }
    const menu = await success(client, 'get_menu', { restaurant_id: 'R001' });
    expect(menu.restaurant.restaurant_id).toBe('R001');
    expect(menu.dishes).toHaveLength(25);
    expect(menu.dishes).toContainEqual(expect.objectContaining({ dish_id: 'D0001', allowed: true }));
    const cart = await success(client, 'add_to_cart', { dish_id: 'D0001' });
    expect(cart.items).toEqual([expect.objectContaining({ dish_id: 'D0001', quantity: 1 })]);
    const preview = await success(client, 'preview_order');
    const order = await success(client, 'place_order', { confirmation_id: preview.confirmation_id });
    expect(order.items).toEqual([expect.objectContaining({ dish_id: 'D0001', quantity: 1 })]);
  });
});

it.each([undefined, 'Bearer unknown-token'])('returns HTTP 401 for authorization %s', async (authorization) => {
  const response = await fetch(MCP_URL, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      ...(authorization ? { authorization } : {}),
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
  });
  expect(response.status).toBe(401);
  expect(response.headers.get('www-authenticate')).toMatch(/\bBearer\b/i);
  await response.body?.cancel();
});

it('accepts published aliases and keeps the explicit argument when both are provided', async () => {
  const { client } = await openClient({ city: 'bangalore' });
  onTestFinished(() => client.close());
  for (const args of [{ restaurantId: 'R001' }, { id: 'R001' }]) {
    expect((await success(client, 'get_menu', args)).restaurant.restaurant_id).toBe('R001');
  }
  for (const [index, args] of [{ dishId: 'D0001' }, { item_id: 'D0001' }, { itemId: 'D0001' }, { id: 'D0001' }].entries()) {
    const cart = await success(client, 'add_to_cart', { ...args, qty: 2, restaurantId: 'R999' });
    expect(cart.items).toEqual([expect.objectContaining({ dish_id: 'D0001', quantity: 2 * (index + 1) })]);
  }
  const updated = await success(client, 'update_cart_item', { id: 'D0002', dish_id: 'D0001', qty: 1 });
  expect(updated.items).toEqual([expect.objectContaining({ dish_id: 'D0001', quantity: 1 })]);
  expect((await success(client, 'search_restaurants')).city).toBe('Bengaluru');
  expect((await success(client, 'search_restaurants', { city: 'mumbai' })).city).toBe('Mumbai');
  refused(await call(client, 'track_order', { id: 12345 }), 'NOT_FOUND');
  const preview = await success(client, 'preview_order');
  const order = await success(client, 'place_order', { confirmationId: preview.confirmation_id });
  refused(await call(client, 'place_order', { id: preview.confirmation_id }), 'CONFIRMATION_USED');
  expect((await success(client, 'track_order', { orderId: order.order_id })).order_id).toBe(order.order_id);
  expect((await success(client, 'cancel_order', { id: order.order_id })).status).toBe('CANCELLED');
});
