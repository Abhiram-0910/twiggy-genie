import { expect, it } from 'vitest';
import type { Progress } from '@/contract';
import { orderProgress, orderStatusHistory } from '@/domain/status';

const placedAt = new Date('2026-12-22T12:00:00Z');
const at = (seconds: number) => new Date(placedAt.getTime() + 1000 * seconds);

const STAGES: [number, Progress['status'], Progress['next_status'], Progress['seconds_to_next'], boolean][] = [
  [-10, 'PLACED', 'ACCEPTED', 60, true],
  [0, 'PLACED', 'ACCEPTED', 60, true],
  [59.999, 'PLACED', 'ACCEPTED', 1, true],
  [60, 'ACCEPTED', 'PREPARING', 30, true],
  [89.999, 'ACCEPTED', 'PREPARING', 1, true],
  [90, 'PREPARING', 'OUT_FOR_DELIVERY', 60, false],
  [149.999, 'PREPARING', 'OUT_FOR_DELIVERY', 1, false],
  [150, 'OUT_FOR_DELIVERY', 'DELIVERED', 90, false],
  [239.999, 'OUT_FOR_DELIVERY', 'DELIVERED', 1, false],
  [240, 'DELIVERED', null, null, false],
  [241, 'DELIVERED', null, null, false],
];

it.each(STAGES)('reports progress at %s seconds', (seconds, status, next_status, seconds_to_next, can_cancel) => {
  expect(orderProgress(placedAt, null, at(seconds))).toEqual({ status, next_status, seconds_to_next, can_cancel });
});

it('keeps cancellation terminal after the original delivery time', () => {
  for (const seconds of [25, 60, 240]) {
    expect(orderProgress(placedAt, at(25), at(seconds))).toEqual({
      status: 'CANCELLED', next_status: null, seconds_to_next: null, can_cancel: false,
    });
  }
});

it('records a transition at its exact boundary and never includes future stages', () => {
  const history = (seconds: number) => orderStatusHistory(placedAt, null, at(seconds));
  expect(history(-10)).toEqual([{ status: 'PLACED', reached_at: placedAt.toISOString() }]);
  expect(history(59.999)).toEqual(history(0));
  expect(history(60)).toEqual([
    { status: 'PLACED', reached_at: placedAt.toISOString() },
    { status: 'ACCEPTED', reached_at: at(60).toISOString() },
  ]);
});

it('keeps the stages reached before cancellation and records its actual time', () => {
  const cancelledAt = at(62.345);
  expect(orderStatusHistory(placedAt, cancelledAt, at(240))).toEqual([
    { status: 'PLACED', reached_at: placedAt.toISOString() },
    { status: 'ACCEPTED', reached_at: at(60).toISOString() },
    { status: 'CANCELLED', reached_at: cancelledAt.toISOString() },
  ]);
});
