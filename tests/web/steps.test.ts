import { expect, test } from 'vitest';
import { stepsOf } from '@/components/browse/steps';

test('a limit is offered only when it leaves something out and something in', () => {
  expect(stepsOf([92, 228, 343], 100)).toEqual([100, 200, 300]);
  expect(stepsOf([100, 300], 100)).toEqual([200]);
  expect(stepsOf([3.4, 4.1], 0.5)).toEqual([3.5, 4]);
  expect(stepsOf([250, 250], 100)).toEqual([]);
  expect(stepsOf([], 100)).toEqual([]);
});
