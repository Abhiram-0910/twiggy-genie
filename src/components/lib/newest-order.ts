import type { Order } from '@/contract';
import { secondsToCancel } from '@/domain/status';
import { ROAD } from './words';

const placeOf = (order: Order) => ROAD.findIndex(({ status }) => status === order.status);
/** When each news of an order came to this page. The seconds in it count from then. */
const cameAt = new WeakMap<object, number>();
const came = (order: object) => {
  if (!cameAt.has(order)) cameAt.set(order, Date.now());
  return cameAt.get(order)!;
};
/** What is left now of the seconds that the server gave. Null when nothing can be cancelled any more. */
export function cancelSecondsNow(order: Pick<Order, 'status' | 'can_cancel' | 'seconds_to_next'>, now: number): number | null {
  const given = secondsToCancel(order);
  const left = given === null ? 0 : given - Math.max(0, Math.floor((now - came(order)) / 1000));
  return left > 0 ? left : null;
}

/** An order only goes forward. News from an older look at it, late or twice, change nothing, and after "Delivered" or "Cancelled" nothing comes any more. */
export function newestOf(before: Order | undefined, next: Order): Order {
  came(next);
  if (!before || before.order_id !== next.order_id) return next;
  if (before.status === 'CANCELLED' || before.status === 'DELIVERED') return before;
  return next.status === 'CANCELLED' || placeOf(next) >= placeOf(before) ? next : before;
}
