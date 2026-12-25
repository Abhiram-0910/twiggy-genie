import type { Order } from '@/contract';
import { ROAD } from './words';

const placeOf = (order: Order) => ROAD.findIndex(({ status }) => status === order.status);
/** An order only goes forward. News from an older look at it, late or twice, change nothing, and after "Delivered" or "Cancelled" nothing comes any more. */
export function newestOf(before: Order | undefined, next: Order): Order {
  if (!before || before.order_id !== next.order_id) return next;
  if (before.status === 'CANCELLED' || before.status === 'DELIVERED') return before;
  return next.status === 'CANCELLED' || placeOf(next) >= placeOf(before) ? next : before;
}
