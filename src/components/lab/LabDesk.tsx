'use client';

import { type ComponentType, useEffect, useLayoutEffect, useState } from 'react';
import type { Order } from '@/contract';
import { useOrderStream } from '@/components/lib/order-stream';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ExpressChat } from './express/ExpressChat';
import { ExpressHome } from './express/ExpressHome';
import { LedgerChat } from './ledger/LedgerChat';
import { LedgerHome } from './ledger/LedgerHome';
import { Header } from './parts/Header';
import { PartsSheet } from './PartsSheet';
import { TableChat } from './table/TableChat';
import { TableHome } from './table/TableHome';
import { useBillInView, useRefusalToast } from './use-lab-effects';
import { type LabView, useLabView } from './use-lab-view';

export type ScreenProps = { view: LabView; ask: (text?: string) => void };

const DIRECTIONS = {
  express: { label: 'A Express', Home: ExpressHome, Chat: ExpressChat },
  table: { label: 'B Table', Home: TableHome, Chat: TableChat },
  ledger: { label: 'C Ledger', Home: LedgerHome, Chat: LedgerChat },
} satisfies Record<string, { label: string; Home: ComponentType<ScreenProps>; Chat: ComponentType<ScreenProps> }>;
const SCREENS = { home: 'Home', chat: 'Chat', parts: 'Parts' };

export type Direction = keyof typeof DIRECTIONS;
export type Screen = keyof typeof SCREENS;

/** The address carries the choice, for example #table/chat, so that a direction can be sent as a link. */
function fromAddress(): { direction: Direction; screen: Screen } {
  const [direction = '', screen = ''] = window.location.hash.slice(1).split('/');
  return {
    direction: direction in DIRECTIONS ? (direction as Direction) : 'express',
    screen: screen in SCREENS ? (screen as Screen) : 'home',
  };
}

/** One status stream for each order, as on the chat page. */
function LiveOrder({ order, onUpdate }: { order: Order; onUpdate: (next: Order) => void }) {
  useOrderStream(order, onUpdate);
  return null;
}

/** One conversation, shown in three directions. Switching keeps the chat, the bill and the order. */
export function LabDesk({ onStartOver }: { onStartOver: () => void }) {
  const [{ direction, screen }, setShown] = useState(fromAddress);
  const view = useLabView();
  const { genie } = view;
  const { Home, Chat } = DIRECTIONS[direction];

  useLayoutEffect(() => {
    // On the root element, because dialogs and tooltips are drawn outside of the page.
    document.documentElement.dataset.direction = direction;
    window.history.replaceState(null, '', `#${direction}/${screen}`);
  }, [direction, screen]);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [screen]);
  useBillInView(view, screen === 'chat', direction);
  useRefusalToast(view);

  /** The first request: what stands in the box, or a ready sentence. */
  function ask(text?: string) {
    if (text) {
      genie.composer.onChange('');
      genie.send(text);
    } else genie.composer.onSubmit();
    setShown({ direction, screen: 'chat' });
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-2 border-b bg-muted px-4 py-2 md:px-8" data-lab-bar>
        <Tabs value={direction} onValueChange={(next) => setShown({ direction: next as Direction, screen })}>
          <TabsList aria-label="Direction">
            {Object.entries(DIRECTIONS).map(([key, { label }]) => <TabsTrigger key={key} value={key} className="px-3 md:px-4">{label}</TabsTrigger>)}
          </TabsList>
        </Tabs>
        <Tabs value={screen} onValueChange={(next) => setShown({ direction, screen: next as Screen })}>
          <TabsList aria-label="Screen">
            {Object.entries(SCREENS).map(([key, label]) => <TabsTrigger key={key} value={key} className="px-3 md:px-4">{label}</TabsTrigger>)}
          </TabsList>
        </Tabs>
        <Button variant="ghost" className="ml-auto px-3" onClick={onStartOver}>Start over</Button>
      </div>
      <Header direction={direction} onHome={() => setShown({ direction, screen: 'home' })} />
      {screen === 'home' ? <Home view={view} ask={ask} /> : screen === 'chat' ? <Chat view={view} ask={ask} /> : <PartsSheet />}
      {Object.values(genie.orders.orders).map((order) => <LiveOrder key={order.order_id} order={order} onUpdate={genie.orders.hearOrder} />)}
    </>
  );
}
