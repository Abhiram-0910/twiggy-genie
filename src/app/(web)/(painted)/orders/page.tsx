'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import type { Order, PersonBill, Refusal } from '@/contract';
import { OrderTracker } from '@/components/OrderTracker';
import { RefusalBanner } from '@/components/RefusalBanner';
import { cancelOrder, fetchOrderBill, fetchOrders } from '@/components/lib/api';

const ACTIVE_STATUSES = new Set(['PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY']);

export default function OrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [bills, setBills] = useState<Record<string, PersonBill[]>>({});
  const [loading, setLoading] = useState(true);
  const [loadRefusal, setLoadRefusal] = useState<Refusal | null>(null);
  const [actionRefusal, setActionRefusal] = useState<Refusal | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  const loadBills = useCallback(async (rows: Order[]) => {
    const missing = rows.filter((o) => !bills[o.order_id]);
    if (missing.length === 0) return;
    const entries = await Promise.all(
      missing.map(async (o) => {
        const res = await fetchOrderBill(o.order_id);
        return res.ok ? ([o.order_id, res.people] as const) : null;
      }),
    );
    const updates: Record<string, PersonBill[]> = {};
    for (const entry of entries) {
      if (entry) updates[entry[0]] = entry[1];
    }
    if (Object.keys(updates).length > 0) {
      setBills((prev) => ({ ...prev, ...updates }));
    }
  }, [bills]);

  const load = useCallback(async (clearAction = false) => {
    const res = await fetchOrders();
    if (!res.ok) {
      setLoadRefusal(res.refusal);
      setLoading(false);
      return;
    }
    setLoadRefusal(null);
    if (clearAction) setActionRefusal(null);
    setOrders(res.orders);
    setLoading(false);
    void loadBills(res.orders);
  }, [loadBills]);

  useEffect(() => {
    const id = setTimeout(() => { void load(false); }, 0);
    return () => clearTimeout(id);
  }, [load]);

  const hasActive = orders.some((o) => ACTIVE_STATUSES.has(o.status));
  useEffect(() => {
    if (!hasActive) return;
    const timer = setInterval(() => {
      void load(false);
    }, 5000);
    return () => clearInterval(timer);
  }, [hasActive, load]);

  async function handleCancel(orderId: string) {
    setCancellingId(orderId);
    setActionRefusal(null);
    const res = await cancelOrder(orderId);
    setCancellingId(null);
    if (!res.ok) {
      setActionRefusal(res.refusal);
      return;
    }
    setOrders((prev) => prev.map((o) => (o.order_id === orderId ? res : o)));
  }

  return (
    <div className="container-ledger py-[var(--space-xl)]">
      <div className="mx-auto max-w-3xl flex flex-col gap-[var(--space-lg)]">
        <div className="flex flex-wrap items-baseline justify-between gap-[var(--space-sm)]">
          <div>
            <h1 className="text-3xl font-semibold text-[var(--color-ink)]">Your orders</h1>
            <p className="mt-[var(--space-2xs)] text-base text-[var(--color-ink-2)]">
              Tracked by the order simulator: Placed (0 to 60s), Accepted (60 to 90s), Preparing (90 to 150s), Out for delivery (150 to 240s), then Delivered.
            </p>
          </div>
          <button type="button" onClick={() => void load(true)} className="btn-quiet min-h-10 px-[var(--space-sm)] text-sm">
            Refresh status
          </button>
        </div>

        {loadRefusal && <RefusalBanner refusal={loadRefusal} />}
        {actionRefusal && <RefusalBanner refusal={actionRefusal} />}

        {loading ? (
          <p className="text-base text-[var(--color-ink-2)]">Loading orders…</p>
        ) : orders.length === 0 && !loadRefusal ? (
          <div className="ledger-card p-[var(--space-lg)]">
            <h2 className="text-xl font-semibold text-[var(--color-ink)]">No orders yet</h2>
            <p className="mt-[var(--space-xs)] text-base text-[var(--color-ink-2)]">
              Search dishes, review your proof receipt, and place an order from the order desk.
            </p>
            <div className="mt-[var(--space-md)]">
              <Link href="/chat" className="btn-primary">
                Go to order desk
              </Link>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-[var(--space-md)]">
            {orders.map((order) => (
              <OrderTracker
                key={order.order_id}
                order={order}
                people={bills[order.order_id]}
                cancelling={cancellingId === order.order_id}
                onCancel={handleCancel}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
