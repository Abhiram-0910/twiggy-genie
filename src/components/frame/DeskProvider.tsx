'use client';

import { createContext, type ReactNode, useCallback, useContext, useMemo, useState } from 'react';
import { type Identity, useIdentity } from '@/components/lib/identity';
import { useOrderStream } from '@/components/lib/order-stream';
import { type Desk, type Draft, type Limits, useDesk } from '@/components/lib/use-desk';
import { isRunning } from '@/components/lib/words';
import type { Order } from '@/contract';

const DeskContext = createContext<Desk | null>(null);
type ProviderProps = { limits: Limits; children: ReactNode };

/** One status stream for each running order, whatever page is open. */
function LiveOrder({ order, onNews }: { order: Order; onNews: (next: Order) => void }) {
  useOrderStream(order, onNews);
  return null;
}

function DeskOf({ identity, limits, draft, children }: ProviderProps & { identity: Identity; draft: Draft }) {
  const desk = useDesk(identity, limits, draft);
  const { history, orders } = desk;
  const all = new Map([...(history.orders ?? []), ...Object.values(orders.orders)].map((order) => [order.order_id, order]));
  function hear(next: Order) {
    history.hear(next);
    if (orders.orders[next.order_id]) orders.hearOrder(next);
  }
  return (
    <DeskContext value={desk}>
      {children}
      {[...all.values()].filter(isRunning).map((order) => <LiveOrder key={order.order_id} order={order} onNews={hear} />)}
    </DeskContext>
  );
}

/** Stands around all pages, so the talk, the bill and a running order stay when the page changes. A new person starts clean. */
export function DeskProvider({ limits, children }: ProviderProps) {
  const identity = useIdentity();
  const [{ text, spoken }, setDraft] = useState({ text: '', spoken: false });
  const set = useCallback((next: string, heard = false) => setDraft({ text: next, spoken: heard }), []);
  const draft = useMemo(() => ({ text, spoken, set }), [text, spoken, set]);
  return <DeskOf key={identity.key} identity={identity} limits={limits} draft={draft}>{children}</DeskOf>;
}

export function useTheDesk(): Desk {
  const desk = useContext(DeskContext);
  if (!desk) throw new Error('No DeskProvider around this page');
  return desk;
}
