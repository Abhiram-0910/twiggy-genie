'use client';

import { useCallback, useEffect, useRef } from 'react';
import type { Dish } from '@/contract';
import { useGenieDesk } from '@/components/lib/use-genie-desk';

/** Lines of a bill, a cart and a placed order look the same to the three directions. */
export type PanelLine = { dish_id: string; name: string; quantity: number; unit_price: number; veg_type?: Dish['veg_type'] };

/** Everything the three directions show. They differ in looks only, so all the logic stands here once. */
export function useLabView() {
  const genie = useGenieDesk();
  const { desk, orders, turns, bill, chat, changeQty, addDish } = genie;

  const cart = desk.cart?.items.length ? desk.cart : null;
  const order = !bill && !cart && orders.inTill ? orders.orders[orders.inTill] : undefined;
  const newest = turns.at(-1);
  const lastSearch = turns.flatMap((turn) => turn.answer?.searches ?? []).findLast(({ result }) => result.counts.length > 0);

  // A change by hand ends the bill (D83). Here the next one is asked for at once, so that the yes is never far away.
  const runPreview = useRef(desk.runPreview);
  useEffect(() => {
    runPreview.current = desk.runPreview;
  });
  const edits = useRef(0);
  const recheckAfter = useCallback(async (change: Promise<boolean>) => {
    const mine = ++edits.current;
    if (await change && mine === edits.current) await runPreview.current();
  }, []);

  const stage: 'bill' | 'cart' | 'order' | 'working' | 'empty' = bill ? 'bill' : cart ? 'cart' : order ? 'order' : chat.isBusy ? 'working' : 'empty';
  const lines: PanelLine[] = bill?.receipt.items ?? cart?.items ?? order?.items ?? [];
  // Genie's sentence speaks of the bill before a change by hand, or before an order that was placed by hand.
  const outdated = bill?.from === 'hand' || stage === 'cart' || (order && (newest?.asked !== 'Yes' || order.status === 'CANCELLED'));
  const placing = desk.placing || chat.yesBusyReceiptId !== null;
  return {
    genie, desk, turns, newest, bill, order, stage, lines, placing, lastSearch, outdated,
    busy: chat.isBusy,
    place: bill?.receipt.restaurant ?? cart?.restaurant ?? order?.restaurant,
    total: bill?.receipt.total ?? cart?.total ?? order?.total ?? 0,
    receipt: bill?.receipt ?? (order && orders.receipts[order.order_id]),
    onBill: genie.onBill,
    changeQty: (dishId: string, quantity: number) => void recheckAfter(changeQty(dishId, quantity)),
    addDish: (dishId: string, replace = false) => void recheckAfter(addDish(dishId, replace)),
  };
}

export type LabView = ReturnType<typeof useLabView>;
