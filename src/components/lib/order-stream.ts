'use client';

import { useEffect, useRef } from 'react';
import type { Order } from '@/contract';
import { getGuestToken } from './auth-client';

const TERMINAL_STATUSES = new Set<Order['status']>(['DELIVERED', 'CANCELLED']);
const STALE_STREAM_MS = 12_000;

/** Subscribes to GET /api/orders/{id}/stream with guest/cookie auth, a 12s silence watchdog, and auto-reconnect. */
export function useOrderStream(order: Order | null, onUpdate: (next: Order) => void) {
  const onUpdateRef = useRef(onUpdate);
  useEffect(() => {
    onUpdateRef.current = onUpdate;
  }, [onUpdate]);

  const orderId = order?.order_id ?? null;
  const isTerminal = order ? TERMINAL_STATUSES.has(order.status) : true;

  useEffect(() => {
    if (!orderId || isTerminal) return;

    let cancelled = false;
    let controller: AbortController | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let reachedTerminal = false;

    async function connect() {
      if (cancelled || reachedTerminal) return;
      controller = new AbortController();
      let timedOutStale = false;
      let staleTimer: ReturnType<typeof setTimeout> | null = null;

      const resetStaleTimer = () => {
        if (staleTimer) clearTimeout(staleTimer);
        staleTimer = setTimeout(() => {
          timedOutStale = true;
          controller?.abort();
        }, STALE_STREAM_MS);
      };

      const headers = new Headers();
      const guestToken = getGuestToken();
      if (guestToken) headers.set('authorization', `Bearer ${guestToken}`);

      try {
        resetStaleTimer();
        const res = await fetch(`/api/orders/${encodeURIComponent(orderId!)}/stream`, {
          headers,
          credentials: 'include',
          signal: controller.signal,
        });

        if (!res.ok || !res.body) {
          if (staleTimer) clearTimeout(staleTimer);
          if (res.status === 404 || res.status === 401 || res.status === 403) return;
          scheduleReconnect(2000);
          return;
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (!cancelled && !reachedTerminal) {
          resetStaleTimer();
          const { value, done } = await reader.read();
          if (done) break;
          resetStaleTimer();
          buffer += decoder.decode(value, { stream: true });

          const lines = buffer.split(/\r?\n/);
          buffer = lines.pop() ?? '';

          for (const line of lines) {
            if (!line || line.startsWith(':')) continue;
            if (line.startsWith('data:')) {
              const payload = line.slice(5).trim();
              if (!payload) continue;
              try {
                const next = JSON.parse(payload) as Order;
                if (next && next.order_id === orderId) {
                  onUpdateRef.current(next);
                  if (TERMINAL_STATUSES.has(next.status)) {
                    reachedTerminal = true;
                  }
                }
              } catch {
                // Ignore malformed SSE frames.
              }
            }
          }
        }
      } catch {
        if (cancelled) return;
      } finally {
        if (staleTimer) clearTimeout(staleTimer);
      }

      if (!cancelled && !reachedTerminal) {
        scheduleReconnect(timedOutStale ? 0 : 2000);
      }
    }

    function scheduleReconnect(delayMs: number) {
      if (cancelled || reachedTerminal) return;
      reconnectTimer = setTimeout(() => {
        void connect();
      }, delayMs);
    }

    void connect();

    return () => {
      cancelled = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      controller?.abort();
    };
  }, [orderId, isTerminal]);
}
