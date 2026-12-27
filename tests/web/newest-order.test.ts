import { afterEach, describe, expect, it, vi } from 'vitest';
import { cancelSecondsNow, newestOf } from '@/components/lib/newest-order';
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

describe('the seconds left to cancel', () => {
  afterEach(() => void vi.useRealTimers());
  const placed = (seconds_to_next: number) => ({ order_id: 'ord_1', status: 'PLACED', can_cancel: true, seconds_to_next }) as Order;

  it('go down from what the server said, counted from the moment the news came', () => {
    vi.useFakeTimers({ now: 1_000_000 });
    const order = newestOf(undefined, placed(60));
    expect(cancelSecondsNow(order, Date.now())).toBe(90);
    vi.advanceTimersByTime(48_000);
    // Another page opens and shows the same news: it does not begin at 90 again.
    expect(cancelSecondsNow(newestOf(order, order), Date.now())).toBe(42);
    vi.advanceTimersByTime(42_000);
    expect(cancelSecondsNow(order, Date.now())).toBeNull();
  });
  it('begin anew with news of the server, and are gone when it says that nothing can be cancelled', () => {
    vi.useFakeTimers({ now: 1_000_000 });
    const old = newestOf(undefined, placed(60));
    vi.advanceTimersByTime(20_000);
    expect(cancelSecondsNow(newestOf(old, placed(39)), Date.now())).toBe(69);
    expect(cancelSecondsNow({ ...placed(5), can_cancel: false }, Date.now())).toBeNull();
    expect(cancelSecondsNow({ ...placed(5), seconds_to_next: null }, Date.now())).toBeNull();
  });
});
