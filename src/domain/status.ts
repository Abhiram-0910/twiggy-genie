import type { OrderStatus, Progress } from '@/contract';

const STAGES: { status: OrderStatus; next: OrderStatus; until: number }[] = [
  { status: 'PLACED', next: 'ACCEPTED', until: 60 },
  { status: 'ACCEPTED', next: 'PREPARING', until: 90 },
  { status: 'PREPARING', next: 'OUT_FOR_DELIVERY', until: 150 },
  { status: 'OUT_FOR_DELIVERY', next: 'DELIVERED', until: 240 },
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
