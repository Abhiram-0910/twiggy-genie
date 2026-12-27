import { STATUS_SECONDS } from '@/contract/policy';
import type { Track, TrackedOrder } from '@/contract/track';
import { orderProgress } from './status';

/** How much of the time between two moments of the order clock has passed, 0 to 1. */
const share = (elapsed: number, from: number, to: number) => Math.min(1, Math.max(0, (elapsed - from) / (to - from)));

/**
 * Where the food is at a moment, by the order clock alone. The server calls it once; the page calls it again with that
 * answer and a later moment, and gets what the server would say then. So a reload and a second device show the same place.
 */
export function trackAt(order: TrackedOrder, now: Date): Track {
  const { order_id, placed_at, cancelled_at, kitchen_name, city, eta_minutes, prep_minutes, travel_minutes, distance_km, measured_to, address, wait } = order;
  const placed = new Date(placed_at);
  const cancelled = cancelled_at === null ? null : new Date(cancelled_at);
  const progress = orderProgress(placed, cancelled, now, wait);
  // Behind the clock by the time that somebody was waited for. While it is held, nothing is cooked.
  const passed = ((cancelled ?? now).getTime() - placed.getTime()) / 1000 - (wait?.seconds ?? 0);
  const elapsed = wait?.holds ? Math.min(passed, STATUS_SECONDS.preparing) : passed;
  const cooked = share(elapsed, STATUS_SECONDS.preparing, STATUS_SECONDS.driving);
  const way = share(elapsed, STATUS_SECONDS.driving, STATUS_SECONDS.delivered);
  const prep_minutes_left = Math.ceil(prep_minutes * (1 - cooked));
  const travel_minutes_left = Math.ceil(travel_minutes * (1 - way));
  return {
    order_id, placed_at, cancelled_at, as_of: now.toISOString(), kitchen_name, city,
    eta_minutes, prep_minutes, travel_minutes, distance_km, measured_to, address,
    ...progress, cooked, shown_seconds: STATUS_SECONDS.delivered, ...(wait && { wait }),
    on_the_way: progress.status === 'OUT_FOR_DELIVERY' ? way : null,
    ...(cancelled
      ? { places: null, prep_minutes_left: null, travel_minutes_left: null, minutes_left: null, km_left: null }
      : { places: order.places, prep_minutes_left, travel_minutes_left, minutes_left: prep_minutes_left + travel_minutes_left, km_left: Math.round(distance_km * (1 - way) * 10) / 10 }),
  };
}
