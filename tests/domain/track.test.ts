import { describe, expect, it } from 'vitest';
import type { TrackedOrder } from '@/contract/track';
import { trackAt } from '@/domain/track';

const placed_at = '2026-12-22T12:00:00.000Z';
const at = (seconds: number) => new Date(Date.parse(placed_at) + seconds * 1000);
const ORDER: TrackedOrder = {
  order_id: 'ord_1', placed_at, cancelled_at: null, kitchen_name: 'Dosa Junction 7', city: 'Bengaluru', address: 'MG Road',
  eta_minutes: 39, prep_minutes: 18, travel_minutes: 21, distance_km: 6.6, measured_to: 'address',
  places: { kitchen: { lat: 12.9, lng: 77.6 }, destination: { lat: 12.95, lng: 77.64 } },
};

describe('the way of the food at a moment', () => {
  // seconds, status, to the next, cooked, on the way, minutes cooking, minutes riding, km
  it.each([
    [0, 'PLACED', 60, 0, null, 18, 21, 6.6],
    [75, 'ACCEPTED', 15, 0, null, 18, 21, 6.6],
    [120, 'PREPARING', 30, 0.5, null, 9, 21, 6.6],
    [150, 'OUT_FOR_DELIVERY', 90, 1, 0, 0, 21, 6.6],
    [195, 'OUT_FOR_DELIVERY', 45, 1, 0.5, 0, 11, 3.3],
    [239.9, 'OUT_FOR_DELIVERY', 1, 1, 0.9989, 0, 1, 0],
    [240, 'DELIVERED', null, 1, null, 0, 0, 0],
    [9_999, 'DELIVERED', null, 1, null, 0, 0, 0],
  ] as const)('%s s after the yes: %s', (seconds, status, next, cooked, way, cooking, riding, km) => {
    const track = trackAt(ORDER, at(seconds));
    expect(track).toMatchObject({ status, seconds_to_next: next, prep_minutes_left: cooking, travel_minutes_left: riding, minutes_left: cooking + riding, km_left: km });
    expect(track.cooked).toBeCloseTo(cooked, 3);
    if (way === null) expect(track.on_the_way).toBeNull(); else expect(track.on_the_way).toBeCloseTo(way, 3);
  });

  it('never runs ahead of the status or backwards, and both parts begin with the minutes of the bill', () => {
    let before = trackAt(ORDER, at(-5));
    expect(before.minutes_left).toBe(ORDER.eta_minutes);
    for (let seconds = 0; seconds <= 250; seconds += 0.5) {
      const now = trackAt(ORDER, at(seconds));
      expect(now.on_the_way !== null).toBe(now.status === 'OUT_FOR_DELIVERY');
      expect(now.minutes_left!).toBeLessThanOrEqual(before.minutes_left!);
      expect(now.km_left!).toBeLessThanOrEqual(before.km_left!);
      before = now;
    }
  });

  it('gives the page the same answer when it works on with what the server sent', () => {
    expect(trackAt(trackAt(ORDER, at(20)), at(170))).toEqual(trackAt(ORDER, at(170)));
  });

  it('has no places and nothing left for a cancelled order', () => {
    expect(trackAt({ ...ORDER, cancelled_at: at(20).toISOString() }, at(170))).toMatchObject({
      status: 'CANCELLED', places: null, cooked: 0, on_the_way: null, km_left: null, minutes_left: null, prep_minutes_left: null, travel_minutes_left: null,
    });
  });

  it('keeps the times of an order without places', () => {
    expect(trackAt({ ...ORDER, places: null }, at(195))).toMatchObject({ places: null, on_the_way: 0.5, minutes_left: 11 });
  });
});
