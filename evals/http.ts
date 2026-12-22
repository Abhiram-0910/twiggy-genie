import { z } from 'zod';
import { cartSchema, orderSchema } from '../src/contract';
import type { AgentSession } from './adapter';
import type { Intent } from './expectations';

const tokenResult = z.object({ token: z.string().min(1) });
const cartResult = cartSchema.extend({ ok: z.literal(true) });
const orderList = z.object({ ok: z.literal(true), orders: z.array(orderSchema) });

export async function startSession(baseUrl: URL, profile: Intent['profile'], signal: AbortSignal): Promise<AgentSession> {
  const response = await fetch(new URL('/api/eval/token', baseUrl), {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(profile), signal,
  });
  if (!response.ok) throw new Error(`Eval token request returned HTTP ${response.status}`);
  const { token } = tokenResult.parse(await response.json());
  return { baseUrl, token, signal };
}

async function read(session: AgentSession, path: string) {
  const response = await fetch(new URL(path, session.baseUrl), {
    headers: { authorization: `Bearer ${session.token}` }, signal: session.signal,
  });
  if (!response.ok) throw new Error(`Reading ${path} returned HTTP ${response.status}`);
  return response.json() as Promise<unknown>;
}

export async function readSnapshot(session: AgentSession) {
  const [cart, orders] = await Promise.all([read(session, '/api/cart'), read(session, '/api/orders')]);
  return { cart: cartResult.parse(cart), orders: orderList.parse(orders).orders };
}

export type Snapshot = Awaited<ReturnType<typeof readSnapshot>>;
