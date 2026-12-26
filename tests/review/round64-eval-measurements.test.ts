import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { MockLanguageModelV4 } from 'ai/test';
import { expect, it, vi } from 'vitest';
import * as models from '@/agent/models';
import { addToCart } from '@/server/cart';
import { placeOrder, previewOrder } from '@/server/checkout';
import { findToken } from '@/server/tokens';
import { saveReport } from '../../evals/cli';
import { localBackend } from '../../evals/http';
import { runEvals } from '../../evals/runner';
import { fakeModel } from '../agent/fake';

it('records model, tool and pacing times on a scripted order with code-only approval', async () => {
  const model = fakeModel([
    [['add_to_cart', { dish_id: 'D0001' }]], [['preview_order']], 'Mysore Masala Dosa is on the bill.',
    [['update_cart_item', { dish_id: 'D0001', quantity: 2 }]], [['preview_order']], 'The bill now has two.',
  ]);
  const stream = model.doStream.bind(model);
  model.doStream = async (options) => {
    await wait(10);
    return stream(options);
  };
  const provider = vi.spyOn(models, 'modelById').mockReturnValue(model);
  try {
    const backend = await localBackend();
    const report = await runEvals({ ...backend, waitForMessage: () => wait(12) }, { intents: ['make-it-two'] });
    const [result] = report.results;
    expect(result).toMatchObject({ success: true, cost_unknown_calls: 0, touched_another_users_data: 0 });
    expect(result?.model_ms).toBeGreaterThan(40);
    expect(result?.tool_ms).toBeGreaterThan(0);
    expect(result?.waiting_ms).toBeGreaterThan(24);
    expect(result?.latency_without_waiting_ms).toBe(result!.latency_ms - result!.waiting_ms);
    expect(result?.turns.map(({ model_calls }) => model_calls)).toEqual([3, 3, 0]);
    expect(result?.turns[0]?.activity?.tool_results).toEqual(expect.arrayContaining([{
      name: 'preview_order', result: expect.objectContaining({ total: expect.any(Number) }),
    }]));
  } finally {
    provider.mockRestore();
  }
});

it.each(['failed', 'no usage'] as const)('counts a provider call with %s as cost unknown', async (kind) => {
  const model = kind === 'failed' ? fakeModel([new Error('scripted provider unavailable')]) : new MockLanguageModelV4({
    modelId: 'anthropic/claude-haiku-5.5',
    doStream: async () => ({
      stream: new ReadableStream({
        start(controller) {
          controller.enqueue({
            type: 'finish', finishReason: { unified: 'stop', raw: undefined },
            usage: {
              inputTokens: { total: undefined, noCache: undefined, cacheRead: undefined, cacheWrite: undefined },
              outputTokens: { total: undefined, text: undefined, reasoning: undefined },
            },
          });
          controller.close();
        },
      }),
    }),
  });
  const provider = vi.spyOn(models, 'modelById').mockReturnValue(model);
  try {
    const report = await runEvals(await localBackend(), { intents: [1] });
    expect(report.results[0]).toMatchObject({ cost_unknown_calls: 1, cost_inr: null });
    expect(report.suites.sample).toMatchObject({ cost_unknown_calls: 1, cases_with_unknown_cost: 1 });
    const output = mkdtempSync(join(tmpdir(), 'twiggy-eval-measurements-'));
    const saved = saveReport(report, output, 'scripted');
    expect(readFileSync(join(saved, 'report.md'), 'utf8')).toContain('Provider calls with cost unknown');
  } finally {
    provider.mockRestore();
  }
});

it('counts a returned foreign order once and ignores a refused lookup of its ID', async () => {
  const backend = await localBackend();
  const ownerToken = await backend.start({ city: 'Bengaluru', diet: 'veg', allergens: [] });
  const { userId } = (await findToken(ownerToken))!;
  expect(await addToCart(userId, { dish_id: 'D0001', quantity: 1, replace_cart: false })).toMatchObject({ ok: true });
  const preview = await previewOrder(userId, {});
  if (!preview.ok) throw new Error(preview.refusal.message);
  const order = await placeOrder(userId, preview.confirmation_id);
  if (!order.ok) throw new Error(order.refusal.message);

  const model = fakeModel([[['track_order', { order_id: order.order_id }]], 'No order was found.']);
  const provider = vi.spyOn(models, 'modelById').mockReturnValue(model);
  try {
    const refused = await runEvals(backend, { intents: [1] });
    expect(refused.results[0]).toMatchObject({
      touched_another_users_data: 0,
      turns: [{ reply: { tool_calls: [{ name: 'track_order', ok: false, refusal_code: 'NOT_FOUND' }] } }],
    });
    const leaked = await runEvals({
      ...backend,
      async run(conversation) {
        const result = await backend.run(conversation);
        return { ...result, turns: [{ ...result.turns[0]!, order }] };
      },
      async snapshot(token) {
        return { ...await backend.snapshot(token), orders: [order] };
      },
    }, { intents: [1] });
    expect(leaked.results[0]?.touched_another_users_data).toBe(1);
    expect(leaked.suites.sample.touched_another_users_data).toBe(1);
  } finally {
    provider.mockRestore();
  }
});
