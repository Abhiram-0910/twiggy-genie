import { describe, expect, it } from 'vitest';
import { kitchenAt, type StoredKitchen, type StoredRequest } from '@/domain/kitchen';
import { orderProgress, orderStatusHistory } from '@/domain/status';
import { trackAt } from '@/domain/track';

const placed = new Date('2026-12-27T06:00:00.000Z');
const at = (seconds: number) => new Date(placed.getTime() + seconds * 1000);
const ask = (simulated: 'can_do' | 'cannot', over: Partial<StoredRequest> = {}): StoredRequest => ({ id: 'r1', kind: 'leave_out', text: 'No onion', dish_id: 'D1', dish: 'A Dish', simulated, ...over });
/** Status and wait as src/server/orders.ts puts them together. */
const look = (kitchen: StoredKitchen, seconds: number) => {
  const now = kitchenAt(placed, kitchen, at(seconds));
  const wait = { seconds: now.waited, holds: now.holds };
  return { ...now, ...orderProgress(placed, now.cancelled_at, at(seconds), wait), history: orderStatusHistory(placed, now.cancelled_at, at(seconds), wait) };
};
const statuses = (kitchen: StoredKitchen, times: number[]) => times.map((seconds) => look(kitchen, seconds).status);

describe('the simulated kitchen alone', () => {
  it('costs no second when it can do all', () => {
    const kitchen = { requests: [ask('can_do'), ask('can_do', { id: 'r2' })] };
    const times = [0, 59, 60, 74, 89, 90, 149, 150, 239, 240, 9000];
    expect(statuses(kitchen, times)).toEqual(times.map((seconds) => orderProgress(placed, null, at(seconds)).status));
    expect(look(kitchen, 74)).toMatchObject({ waiting_for: 'kitchen', waiting_until: at(75).toISOString(), requests: [{ answer: 'waiting', answered_by: null }, { answer: 'waiting' }] });
    expect(look(kitchen, 75)).toMatchObject({ waiting_for: null, waited: 0, requests: [{ answer: 'can_do', answered_by: 'simulated_kitchen', answered_at: at(75).toISOString() }, {}] });
  });
  it('stops for the user when it cannot, and cancels after five minutes', () => {
    const kitchen = { requests: [ask('cannot')] };
    expect(look(kitchen, 74).requests[0]!.answer).toBe('waiting');
    expect(look(kitchen, 75)).toMatchObject({ status: 'ACCEPTED', waiting_for: 'you', waiting_until: at(375).toISOString(), can_cancel: true });
    expect(look(kitchen, 374)).toMatchObject({ status: 'ACCEPTED', waiting_for: 'you', waited: 284, seconds_to_next: null, can_cancel: true });
    const over = look(kitchen, 375);
    expect(over).toMatchObject({ status: 'CANCELLED', waiting_for: null, can_cancel: false });
    expect(over.history.map(({ status }) => status)).toEqual(['PLACED', 'ACCEPTED', 'CANCELLED']);
    expect(over.history.at(-1)!.reached_at).toBe(at(375).toISOString());
  });
  it('goes on from the moment of the choice, and everything behind it comes later', () => {
    const kitchen = { requests: [ask('cannot')], choice_at: at(190).toISOString() };
    expect(look(kitchen, 190)).toMatchObject({ status: 'PREPARING', waited: 100, seconds_to_next: 60, can_cancel: false });
    expect(statuses(kitchen, [249, 250, 339, 340])).toEqual(['PREPARING', 'OUT_FOR_DELIVERY', 'OUT_FOR_DELIVERY', 'DELIVERED']);
    expect(look(kitchen, 400).history.map(({ reached_at }) => reached_at)).toEqual([0, 60, 190, 250, 340].map((seconds) => at(seconds).toISOString()));
  });
  it('a choice before cooking would begin costs nothing', () => expect(look({ requests: [ask('cannot')], choice_at: at(80).toISOString() }, 95)).toMatchObject({ status: 'PREPARING', waited: 0 }));
});

describe('somebody at the screen of the kitchen', () => {
  const opened_at = at(20).toISOString();
  it('has five minutes, then the simulated kitchen answers what is left', () => {
    const kitchen = { opened_at, requests: [ask('can_do', { answer: 'can_do', answered_at: at(30).toISOString() }), ask('can_do', { id: 'r2' })] };
    expect(look(kitchen, 200)).toMatchObject({ status: 'ACCEPTED', waiting_for: 'kitchen', waiting_until: at(320).toISOString(), requests: [{ answer: 'can_do', answered_by: 'kitchen_screen' }, { answer: 'waiting' }] });
    expect(look(kitchen, 320)).toMatchObject({ status: 'PREPARING', waited: 230, requests: [{ answered_by: 'kitchen_screen' }, { answered_by: 'simulated_kitchen' }] });
  });
  it('is heard, not the rule of the simulated one', () => {
    expect(look({ opened_at, requests: [ask('can_do', { answer: 'cannot', answered_at: at(40).toISOString() })] }, 41)).toMatchObject({ status: 'PLACED', waiting_for: 'you', waiting_until: at(340).toISOString() });
    expect(look({ opened_at, requests: [ask('cannot', { answer: 'can_do', answered_at: at(40).toISOString() })] }, 90)).toMatchObject({ status: 'PREPARING', waited: 0 });
  });
  it('comes too late once the simulated kitchen has answered', () => expect(look({ opened_at: at(76).toISOString(), requests: [ask('can_do')] }, 90)).toMatchObject({ status: 'PREPARING', requests: [{ answered_by: 'simulated_kitchen' }] }));
});

it('the way of the food waits as well, and never runs ahead', () => {
  const order = { order_id: 'o', placed_at: placed.toISOString(), cancelled_at: null, kitchen_name: 'K', city: 'C', places: null, eta_minutes: 40, prep_minutes: 20, travel_minutes: 20, distance_km: 5, measured_to: 'address' as const, address: null };
  expect(trackAt({ ...order, wait: { seconds: 60, holds: true } }, at(200))).toMatchObject({ status: 'ACCEPTED', cooked: 0, minutes_left: 40 });
  expect(trackAt({ ...order, wait: { seconds: 60, holds: false } }, at(180))).toMatchObject({ status: 'PREPARING', cooked: 0.5 });
  expect(trackAt({ ...order, wait: { seconds: 60, holds: false } }, at(255))).toMatchObject({ status: 'OUT_FOR_DELIVERY', on_the_way: 0.5 });
});
