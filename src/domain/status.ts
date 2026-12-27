import type { OrderStatus, OrderStatusHistory, Progress } from '@/contract';
import { STATUS_SECONDS } from '@/contract/policy';

const STAGES: { status: OrderStatus; next: OrderStatus; until: number }[] = [
  { status: 'PLACED', next: 'ACCEPTED', until: STATUS_SECONDS.accepted },
  { status: 'ACCEPTED', next: 'PREPARING', until: STATUS_SECONDS.preparing },
  { status: 'PREPARING', next: 'OUT_FOR_DELIVERY', until: STATUS_SECONDS.driving },
  { status: 'OUT_FOR_DELIVERY', next: 'DELIVERED', until: STATUS_SECONDS.delivered },
];

/** An order with wishes to the kitchen cooks later: `seconds` behind the clock, and while `holds` it does not begin. */
export type Wait = { seconds: number; holds: boolean };
const NO_WAIT: Wait = { seconds: 0, holds: false };
const withWait = (wait: Wait) => STAGES.map((stage) => (stage.status === 'PLACED' ? stage : { ...stage, until: wait.holds ? Infinity : stage.until + wait.seconds }));

export function orderStatusHistory(placedAt: Date, cancelledAt: Date | null, now: Date, wait = NO_WAIT): OrderStatusHistory {
  const placed = placedAt.getTime();
  const end = (cancelledAt ?? now).getTime();
  const history: OrderStatusHistory = [{ status: 'PLACED', reached_at: placedAt.toISOString() }];
  for (const { next, until } of withWait(wait)) {
    const reached = placed + until * 1000;
    if (reached > end) break;
    history.push({ status: next, reached_at: new Date(reached).toISOString() });
  }
  if (cancelledAt) history.push({ status: 'CANCELLED', reached_at: cancelledAt.toISOString() });
  return history;
}

export function orderProgress(placedAt: Date, cancelledAt: Date | null, now: Date, wait = NO_WAIT): Progress {
  if (cancelledAt) {
    return { status: 'CANCELLED', next_status: null, seconds_to_next: null, can_cancel: false };
  }
  const elapsed = Math.max(0, (now.getTime() - placedAt.getTime()) / 1000);
  const stage = withWait(wait).find(({ until }) => elapsed < until);
  if (!stage) {
    return { status: 'DELIVERED', next_status: null, seconds_to_next: null, can_cancel: false };
  }
  return {
    status: stage.status,
    next_status: stage.next,
    seconds_to_next: Number.isFinite(stage.until) ? Math.ceil(stage.until - elapsed) : null,
    can_cancel: stage.status === 'PLACED' || stage.status === 'ACCEPTED',
  };
}
