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

// On 734d4eb the closing sentence took a lost checkout reply for no order. Repaired.
it.each([
  ['Is it very spicy?', 'It is a 4 out of 5.', 'I was checking your order and'],
  ['What is the total?', 'The total is ₹272.', 'I sent the confirmation and'],
  ['When will it arrive?', 'The estimate is 28 minutes.', 'The checkout service has'],
  ['Does this have dairy?', 'Yes, it contains dairy.', 'I was waiting for the order to'],
])('does not deny a saved order after losing the checkout response, following %s', async (question, answer, incomplete) => {
  const { user, send } = await talk({ budget: 1500 });
  const bill = await send('Kadai Paneer, please.', [
    [['add_to_cart', { dish_id: 'D0618' }]],
    [['preview_order']],
    'Shall I place it?',
  ]);
  expect(bill.receipt?.receipt.total).toBe(272);
  await send(question, [answer]);
  expect(await send('yes', null)).toMatchObject({ order: null, receipt: { receipt: { total: 272 } } });
  const closed = await send('yes', [[['place_order']], { half: incomplete, then: 'length' }]);

  expect(must(await listOrders(user.id)).orders).toMatchObject([{ total: 272, status: 'PLACED' }]);
  expect(closed.text).toMatch(/cut off/i);
  expect(closed.text).not.toMatch(/nothing was ordered/i);
});
