import { and, inArray, ne } from 'drizzle-orm';
import type { GenieTurn } from '../src/agent/run';
import type { Snapshot } from './http';
import type { TurnActivity } from './activity';

export function exposedOrders(state: Snapshot | null, turn?: GenieTurn, activity?: TurnActivity) {
  const ids = new Set(state?.orders.map(({ order_id }) => order_id));
  if (turn?.order) ids.add(turn.order.order_id);
  for (const { result } of activity?.tool_results ?? []) {
    if (result && typeof result === 'object' && 'ok' in result && result.ok === true
      && 'order_id' in result && typeof result.order_id === 'string') ids.add(result.order_id);
  }
  return [...ids];
}

/** Check ownership with the saved rows, independently of any order returned to the agent. */
export async function foreignOrders(token: string, ids: string[]) {
  if (!ids.length) return [];
  const [{ db }, { order }, { findToken }] = await Promise.all([
    import('../src/db/client'), import('../src/db/schema'), import('../src/server/tokens'),
  ]);
  const identity = await findToken(token);
  if (!identity) throw new Error('Eval identity expired during the ownership check');
  const rows = await db.select({ id: order.id }).from(order)
    .where(and(inArray(order.id, ids), ne(order.user_id, identity.userId)));
  return rows.map(({ id }) => id);
}
