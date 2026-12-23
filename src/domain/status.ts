import type { OrderStatus, Progress } from '@/contract';
import { STATUS_SECONDS } from '@/contract/policy';

const STAGES: { status: OrderStatus; next: OrderStatus; until: number }[] = [
  { status: 'PLACED', next: 'ACCEPTED', until: STATUS_SECONDS.accepted },
  { status: 'ACCEPTED', next: 'PREPARING', until: STATUS_SECONDS.preparing },
  { status: 'PREPARING', next: 'OUT_FOR_DELIVERY', until: STATUS_SECONDS.driving },
  { status: 'OUT_FOR_DELIVERY', next: 'DELIVERED', until: STATUS_SECONDS.delivered },
];

export function orderProgress(placedAt: Date, cancelledAt: Date | null, now: Date): Progress {
  if (cancelledAt) {
    return { status: 'CANCELLED', next_status: null, seconds_to_next: null, can_cancel: false };
  }
  const elapsed = Math.max(0, (now.getTime() - placedAt.getTime()) / 1000);
  const stage = STAGES.find(({ until }) => elapsed < until);
  if (!stage) {
    return { status: 'DELIVERED', next_status: null, seconds_to_next: null, can_cancel: false };
  }
  return {
    status: stage.status,
    next_status: stage.next,
    seconds_to_next: Math.ceil(stage.until - elapsed),
    can_cancel: stage.status === 'PLACED' || stage.status === 'ACCEPTED',
  };
}
