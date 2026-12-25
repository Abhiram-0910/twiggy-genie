import { describe, expect, it } from 'vitest';
import { newestOf } from '@/components/lib/newest-order';
import { type Order, ORDER_STATUSES, type OrderStatus } from '@/contract';

const at = (status: OrderStatus, order_id = 'ord_1') => ({ order_id, status }) as Order;
const ROAD: OrderStatus[] = ['PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED'];

describe('an order on the page', () => {
  it('goes only forward, for every pair of statuses', () => {
    for (const [i, before] of ROAD.entries()) for (const [j, next] of ROAD.entries()) {
      expect(newestOf(at(before), at(next)).status, `${before}, then ${next}`).toBe(ROAD[Math.max(i, j)]);
    }
  });
  it('can be cancelled until it is delivered, and nothing comes after that', () => {
    for (const before of ROAD.slice(0, -1)) expect(newestOf(at(before), at('CANCELLED')).status).toBe('CANCELLED');
    for (const next of ORDER_STATUSES) expect(newestOf(at('CANCELLED'), at(next)).status).toBe('CANCELLED');
    expect(newestOf(at('DELIVERED'), at('CANCELLED')).status).toBe('DELIVERED');
  });
  it('takes the news of the same status, and another order as it is', () => {
    const [old, fresh] = [at('PLACED'), at('PLACED')];
    expect(newestOf(old, fresh)).toBe(fresh);
    expect(newestOf(undefined, old)).toBe(old);
    expect(newestOf(at('DELIVERED'), at('PLACED', 'ord_2'))).toMatchObject({ order_id: 'ord_2', status: 'PLACED' });
  });
});
