import { AsyncLocalStorage } from 'node:async_hooks';
import { registerTelemetry } from 'ai';
import { z } from 'zod';
import type { EvalBackend } from './adapter';
import { cartSchema, orderSchema } from '../src/contract';

const tokenResult = z.object({ token: z.string().min(1) });
const cartResult = cartSchema.extend({ ok: z.literal(true) });
const orderList = z.object({ ok: z.literal(true), orders: z.array(orderSchema) });

export type Snapshot = { cart: z.infer<typeof cartResult>; orders: z.infer<typeof orderSchema>[] };

const modelCalls = new AsyncLocalStorage<{ count: number }>();
registerTelemetry({ onLanguageModelCallStart() {
  const scope = modelCalls.getStore();
  if (scope) scope.count += 1;
} });

export async function localBackend(): Promise<EvalBackend> {
  const [{ runGenie }, { POST: token }, { GET: cart }, { GET: orders }] = await Promise.all([
    import('../src/agent/run'),
    import('../src/app/api/eval/token/route'),
    import('../src/app/api/cart/route'),
    import('../src/app/api/orders/route'),
  ]);
  const context = { params: Promise.resolve({}) };
  return {
    async run(conversation) {
      const scope = { count: 0 };
      const result = await modelCalls.run(scope, () => runGenie(conversation));
      return { ...result, model_calls: scope.count };
    },
    async start(profile) {
      const response = await token(new Request('http://localhost/api/eval/token', {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(profile),
      }));
      return tokenResult.parse(await response.json()).token;
    },
    async snapshot(bearer) {
      const request = (path: string) => new Request(`http://localhost/api/${path}`, {
        headers: { authorization: `Bearer ${bearer}` },
      });
      const [cartResponse, orderResponse] = await Promise.all([
        cart(request('cart'), context), orders(request('orders'), context),
      ]);
      const [rawCart, rawOrderList]: [unknown, unknown] = await Promise.all([cartResponse.json(), orderResponse.json()]);
      // Validate the fields the grader uses and preserve any additional evidence in the HTTP responses.
      cartResult.parse(rawCart);
      orderList.parse(rawOrderList);
      return { cart: rawCart as Snapshot['cart'], orders: (rawOrderList as z.infer<typeof orderList>).orders };
    },
  };
}
