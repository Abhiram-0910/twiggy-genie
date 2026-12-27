'use client';

import { type RefObject, useCallback, useRef, useState } from 'react';
import type { Cart, Order, PersonBill, Receipt, Refusal } from '@/contract';
import { cancelOrder, chooseForOrder, fetchOrderBill, fetchOrders } from './api';
import { newestOf } from './newest-order';

/** An answer runs up to 45 seconds on the server, also when the page no longer listens. */
const LOOK_AGAIN_MS = [0, 5_000, 20_000, 50_000];
const RECENT_MS = 5 * 60_000;

type Options = {
  /** The bill in the till right now, so that it stays on the page under the stamp. */
  billRef: RefObject<Receipt | null>;
  syncCart: () => Promise<Cart | null>;
  onNewOrder: () => void;
};

/** The orders of this conversation: which one is in the till, what became of it, and orders the page did not hear of. */
export function useChatOrders({ billRef, syncCart, onNewOrder }: Options) {
  const [orders, setOrders] = useState<Record<string, Order>>({});
  const [receipts, setReceipts] = useState<Record<string, Receipt>>({});
  const [people, setPeople] = useState<Record<string, PersonBill[]>>({});
  const [inTill, setInTill] = useState<string | null>(null);
  const [recovered, setRecovered] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [cancelRefusal, setCancelRefusal] = useState<Refusal | null>(null);
  const known = useRef(new Set<string>());
  const asked = useRef(new Set<string>());

  const loadPeople = useCallback((orderId: string) => {
    if (asked.current.has(orderId)) return;
    asked.current.add(orderId);
    void fetchOrderBill(orderId).then((res) => {
      if (!res.ok) asked.current.delete(orderId);
      else if (res.people.length > 0) setPeople((before) => ({ ...before, [orderId]: res.people }));
    });
  }, []);

  /** Every news of an order comes through here: from the chat, the yes by hand, the status stream or a look at the server. */
  const hearOrder = useCallback((order: Order, shown = billRef.current) => {
    const id = order.order_id;
    setOrders((before) => ({ ...before, [id]: newestOf(before[id], order) }));
    loadPeople(id);
    if (known.current.has(id)) return;
    known.current.add(id);
    if (shown?.total === order.total && shown.restaurant.restaurant_id === order.restaurant.restaurant_id) {
      setReceipts((before) => ({ ...before, [id]: shown }));
    }
    setInTill(id);
    onNewOrder();
  }, [billRef, loadPeople, onNewOrder]);

  /** Orders from before this page was opened are no news. */
  const knowOlder = useCallback((older: Order[]) => older.forEach(({ order_id }) => known.current.add(order_id)), []);

  /** Loads cart and orders. Shows an order that the page has not heard of. `shown`: its bill, which leaves the till together with the dishes. */
  const lookAtServer = useCallback(async (shown = billRef.current) => {
    const [cart, res] = await Promise.all([syncCart(), fetchOrders()]);
    const newest = res.ok ? res.orders[0] : undefined;
    const isNew = Boolean(newest && !known.current.has(newest.order_id) && Date.now() - new Date(newest.placed_at).getTime() < RECENT_MS);
    if (newest && isNew) {
      setRecovered(newest.order_id);
      hearOrder(newest, shown);
    }
    return { cart, isNew };
  }, [billRef, syncCart, hearOrder]);

  const lookAgain = useCallback((shown = billRef.current) => {
    for (const ms of LOOK_AGAIN_MS) setTimeout(() => void lookAtServer(shown), ms);
  }, [billRef, lookAtServer]);

  async function cancel(orderId: string) {
    setCancellingId(orderId);
    setCancelRefusal(null);
    const res = await cancelOrder(orderId);
    setCancellingId(null);
    if (res.ok) setOrders((before) => ({ ...before, [orderId]: newestOf(before[orderId], res) }));
    else setCancelRefusal(res.refusal);
  }

  /** By hand, beside the same two answers by words. `cancellingId` is set meanwhile, so that no second tap goes out. */
  async function choose(orderId: string, choice: 'cook_as_it_is' | 'cancel') {
    setCancellingId(orderId);
    setCancelRefusal(null);
    const res = await chooseForOrder(orderId, choice);
    setCancellingId(null);
    if (res.ok) setOrders((before) => ({ ...before, [orderId]: newestOf(before[orderId], res.order) }));
    else setCancelRefusal(res.refusal);
  }

  const beginMessage = useCallback(() => {
    setRecovered(null);
    setCancelRefusal(null);
  }, []);
  const clearTill = useCallback(() => setInTill(null), []);
  const forget = useCallback(() => {
    setOrders({});
    setReceipts({});
    setPeople({});
    setInTill(null);
    beginMessage();
  }, [beginMessage]);

  return {
    orders, receipts, people, inTill, recovered, cancellingId, cancelRefusal,
    hearOrder, knowOlder, loadPeople, lookAtServer, lookAgain, cancel, choose, beginMessage, clearTill, forget,
  };
}

export type ChatOrders = ReturnType<typeof useChatOrders>;
