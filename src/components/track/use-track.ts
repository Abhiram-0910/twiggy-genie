'use client';

import { useEffect, useRef, useState } from 'react';
import { apiFetch } from '@/components/lib/api';
import type { Order } from '@/contract';
import type { Track } from '@/contract/track';
import { hasWebGL, liveTrackAt, newerStatus, prefersReducedMotion, wantsLessData } from './geometry';

type TrackState = {
  /** Base response from GET /api/orders/{id}/track (for the current order). */
  base: Track | null;
  /** Offset (ms) between server `as_of` and browser `Date.now()` when fetched. */
  offsetMs: number;
  orderId: string;
  done: boolean;
};

/**
 * Fetches `/api/orders/{id}/track` and advances progress by the order clock, never ahead of `order.status`.
 * Re-fetches when `order.status` advances so server-stepped clocks stay in sync; never blocks the page on errors.
 */
export function useTrack(order: Order | null) {
  const orderId = order && order.status !== 'CANCELLED' ? order.order_id : null;
  const orderStatus = order?.status ?? 'CANCELLED';
  const [state, setState] = useState<TrackState | null>(null);
  const [tickMs, setTickMs] = useState(() => Date.now());
  const [fallback, setFallback] = useState<'none' | 'reduced' | 'save-data' | 'no-webgl' | 'tile-timeout'>('none');

  // Check client environment capabilities on mount (never blocks SSR/first paint).
  useEffect(() => {
    const pick = () => {
      if (wantsLessData()) return 'save-data' as const;
      if (prefersReducedMotion()) return 'reduced' as const;
      if (!hasWebGL()) return 'no-webgl' as const;
      return 'none' as const;
    };
    const update = () => setFallback((prev) => (prev === 'tile-timeout' ? 'tile-timeout' : pick()));
    update();
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  // Fetch track snapshot on order open or status transition.
  const activeRef = useRef(0);
  useEffect(() => {
    if (!orderId || orderStatus === 'CANCELLED') return;
    const seq = ++activeRef.current;
    let cancelled = false;

    void apiFetch<{ track: Track }>(`/api/orders/${encodeURIComponent(orderId)}/track`).then((res) => {
      if (cancelled || activeRef.current !== seq) return;
      if (res.ok) {
        const now = Date.now();
        setTickMs(now);
        setState({ base: res.track, offsetMs: Date.parse(res.track.as_of) - now, orderId, done: true });
      } else {
        setState({ base: null, offsetMs: 0, orderId, done: true });
      }
    });

    return () => {
      cancelled = true;
    };
  }, [orderId, orderStatus]);

  const current = state && state.orderId === orderId ? state : null;
  const base = current?.base ?? null;
  const effectiveStatus = base && order ? newerStatus(order.status, base.status) : orderStatus;

  // Tick smoothly while cooking or on the way; stop once delivered or cancelled.
  useEffect(() => {
    if (!base || effectiveStatus === 'DELIVERED' || effectiveStatus === 'CANCELLED') return;
    const reduced = prefersReducedMotion();
    if (effectiveStatus === 'OUT_FOR_DELIVERY' && !reduced) {
      let frame = 0;
      const step = () => {
        setTickMs(Date.now());
        frame = requestAnimationFrame(step);
      };
      frame = requestAnimationFrame(step);
      return () => cancelAnimationFrame(frame);
    }
    const interval = setInterval(() => setTickMs(Date.now()), reduced ? 1000 : 250);
    return () => clearInterval(interval);
  }, [base, effectiveStatus]);

  if (!orderId || !base || orderStatus === 'CANCELLED') {
    return {
      track: null as Track | null,
      loading: Boolean(orderId && !current?.done),
      fallbackReason: fallback,
      triggerTileFallback: () => setFallback('tile-timeout'),
    };
  }

  const track = liveTrackAt(base, effectiveStatus, tickMs + current!.offsetMs);
  return {
    track,
    loading: false,
    fallbackReason: fallback,
    triggerTileFallback: () => setFallback('tile-timeout'),
  };
}
