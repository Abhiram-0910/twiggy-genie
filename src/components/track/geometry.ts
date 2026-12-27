import { STATUS_SECONDS } from '@/contract/policy';
import type { Order, OrderStatus } from '@/contract';
import type { Track } from '@/contract/track';
import { trackAt } from '@/domain/track';

export type LngLat = [number, number];
export type LatLng = { lat: number; lng: number };

const STATUS_RANK: Record<OrderStatus, number> = {
  PLACED: 0,
  ACCEPTED: 1,
  PREPARING: 2,
  OUT_FOR_DELIVERY: 3,
  DELIVERED: 4,
  CANCELLED: 5,
};

/** Higher status between two non-cancelled statuses. */
export function newerStatus(a: OrderStatus, b: OrderStatus): OrderStatus {
  if (a === 'CANCELLED' || b === 'CANCELLED') return 'CANCELLED';
  return STATUS_RANK[a] >= STATUS_RANK[b] ? a : b;
}

/** Upper clock bound (ms) so client extrapolation never runs ahead of the visible status. */
export function maxMsForStatus(placedAtIso: string, status: Order['status'], waited = 0): number {
  const placedMs = Date.parse(placedAtIso) + (status === 'PLACED' ? 0 : waited * 1000);
  switch (status) {
    case 'PLACED': return placedMs + STATUS_SECONDS.accepted * 1000 - 1;
    case 'ACCEPTED': return placedMs + STATUS_SECONDS.preparing * 1000 - 1;
    case 'PREPARING': return placedMs + STATUS_SECONDS.driving * 1000 - 1;
    case 'OUT_FOR_DELIVERY': return placedMs + STATUS_SECONDS.delivered * 1000 - 1;
    case 'DELIVERED':
    case 'CANCELLED':
      return Infinity;
  }
}

/** Evaluate live track at `nowMs`, clamped so it is never ahead of `orderStatus`. */
export function liveTrackAt(base: Track, orderStatus: Order['status'], rawNowMs: number): Track {
  const ceiling = maxMsForStatus(base.placed_at, orderStatus, base.wait?.seconds);
  const effectiveMs = Math.min(rawNowMs, ceiling);
  return trackAt(base, new Date(effectiveMs));
}

/** Light quadratic Bezier arc between kitchen and destination in [lng, lat] space. */
export function curvedArc(kitchen: LatLng, destination: LatLng, steps = 48): { points: LngLat[]; pointAt: (t: number) => LngLat } {
  const dx = destination.lng - kitchen.lng;
  const dy = destination.lat - kitchen.lat;
  const dist = Math.hypot(dx, dy);
  const mx = (kitchen.lng + destination.lng) / 2;
  const my = (kitchen.lat + destination.lat) / 2;
  const nx = dist > 1e-6 ? -dy / dist : 0;
  const ny = dist > 1e-6 ? dx / dist : 0;
  const sign = ny >= 0 ? 1 : -1;
  const offset = dist * 0.14 * sign;
  const cx = mx + nx * offset;
  const cy = my + ny * offset;

  const pointAt = (rawT: number): LngLat => {
    const t = Math.min(1, Math.max(0, rawT));
    const u = 1 - t;
    return [
      u * u * kitchen.lng + 2 * u * t * cx + t * t * destination.lng,
      u * u * kitchen.lat + 2 * u * t * cy + t * t * destination.lat,
    ];
  };

  const points: LngLat[] = [];
  for (let i = 0; i <= steps; i += 1) {
    points.push(pointAt(i / steps));
  }
  return { points, pointAt };
}

/** Share of the road (0..1) where the tiffin box stands, or null while still at the kitchen. */
export function tiffinShare(track: Track): number | null {
  if (track.status === 'DELIVERED') return 1;
  if (track.status === 'OUT_FOR_DELIVERY') return track.on_the_way ?? 0;
  return null;
}

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function wantsLessData(): boolean {
  if (typeof navigator === 'undefined') return false;
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  return Boolean(conn?.saveData);
}

export function hasWebGL(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch {
    return false;
  }
}
