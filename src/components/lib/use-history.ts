'use client';

import { useCallback, useState } from 'react';
import type { Order, Refusal } from '@/contract';
import { fetchOrders } from './api';
import { newestOf } from './newest-order';
import { useFirstLoad } from './use-first-load';

/** The orders of this person, newest first, as the server keeps them. */
export function useHistory(active: boolean) {
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [problem, setProblem] = useState<Refusal | null>(null);
  const load = useCallback(async () => {
    setProblem(null);
    const res = await fetchOrders();
    setProblem(res.ok ? null : res.refusal);
    if (res.ok) setOrders((before) => res.orders.map((order) => newestOf(before?.find(({ order_id }) => order_id === order.order_id), order)));
  }, []);
  useFirstLoad(active, load);
  const hear = useCallback((next: Order) => setOrders((before) => before?.map((row) => (row.order_id === next.order_id ? newestOf(row, next) : row)) ?? null), []);
  return { orders, problem, load, hear };
}
