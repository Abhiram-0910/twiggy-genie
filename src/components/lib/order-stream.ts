'use client';

import { useEffect, useRef } from 'react';
import type { Order } from '@/contract';
import { getGuestToken } from './auth-client';

const TERMINAL_STATUSES = new Set<Order['status']>(['DELIVERED', 'CANCELLED']);

/** Subscribes to GET /api/orders/{id}/stream with guest/cookie auth and reconnects until terminal status. */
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
      const headers = new Headers();
      const guestToken = getGuestToken();
      if (guestToken) headers.set('authorization', `Bearer ${guestToken}`);

      try {
        const res = await fetch(`/api/orders/${encodeURIComponent(orderId!)}/stream`, {
          headers,
          credentials: 'include',
          signal: controller.signal,
        });

        if (!res.ok || !res.body) {
          if (res.status === 404 || res.status === 401 || res.status === 403) return;
          scheduleReconnect();
          return;
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (!cancelled && !reachedTerminal) {
          const { value, done } = await reader.read();
          if (done) break;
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
      }

      if (!cancelled && !reachedTerminal) {
        scheduleReconnect();
      }
    }

    function scheduleReconnect() {
      if (cancelled || reachedTerminal) return;
      reconnectTimer = setTimeout(() => {
        void connect();
      }, 2000);
    }

    void connect();

    return () => {
      cancelled = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      controller?.abort();
    };
  }, [orderId, isTerminal]);
}
