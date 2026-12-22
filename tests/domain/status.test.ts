import { expect, it } from 'vitest';
import type { Progress } from '@/contract';
import { orderProgress } from '@/domain/status';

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
