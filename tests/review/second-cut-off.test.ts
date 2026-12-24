import { expect, it, vi } from 'vitest';
import { listOrders } from '@/server/orders';
import { talk } from '../agent/fake';
import { must } from '../server/helpers';

vi.mock(import('@/server/mcp'), async (original) => {
  const mcp = await original();
  return {
    ...mcp,
    async serveMcp(request: Request) {
      const call = request.method === 'POST' ? await request.clone().json() as { method?: string; params?: { name?: string } } : null;
      const response = await mcp.serveMcp(request);
      if (call?.method === 'tools/call' && call.params?.name === 'place_order') {
        throw new Error('Review fixture dropped the checkout response after the handler completed');
      }
      return response;
    },
  };
});

// The frozen closing sentence assumes a lost checkout reply means no order was saved.
it.fails('does not say nothing was ordered when the checkout response was lost before the answer broke off', async () => {
  const { user, send } = await talk({ budget: 1500 });
  const bill = await send('Kadai Paneer, please.', [
    [['add_to_cart', { dish_id: 'D0618' }]],
    [['preview_order']],
    'Shall I place it?',
  ]);
  expect(bill.receipt?.receipt.total).toBe(272);
  await send('Is it very spicy?', ['It is a 4 out of 5.']);
  const closed = await send('yes', [[['place_order']], { half: 'I was checking your order and', then: 'length' }]);

  expect(must(await listOrders(user.id)).orders).toMatchObject([{ total: 272, status: 'PLACED' }]);
  expect(closed.text).toMatch(/cut off/i);
  expect(closed.text).not.toMatch(/nothing was ordered/i);
});
