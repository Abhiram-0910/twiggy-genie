'use client';

import { useState } from 'react';
import { useTheDesk } from '@/components/frame/DeskProvider';
import { clockTime, isRunning, itemsLine, ROAD, rupees, statusWords } from '@/components/lib/words';
import { Button } from '@/components/parts/Button';
import { Icon, Tick } from '@/components/parts/Icon';
import type { Order } from '@/contract';
import { Checks } from './Checks';

/** The status as one big word. Its letters turn over when the word changes. */
export const StatusWord = ({ order }: { order: Order }) => {
  const { word } = statusWords(order.status);
  const [first] = useState(word);
  return <div className={`word big ${word.length > 9 ? 'long' : ''} ${word === first ? '' : 'turns'}`} role="status" aria-label={word} key={word}>{[...word].map((letter, i) => <span key={i} aria-hidden="true" style={{ '--i': i } as React.CSSProperties}>{letter}</span>)}</div>;
};
export const Progress = ({ order }: { order: Order }) => {
  const at = ROAD.findIndex(({ status }) => status === order.status);
  return <div className="prog" aria-hidden="true">{ROAD.map(({ status }, i) => <i key={status} className={i <= at ? 'on' : ''} />)}</div>;
};

/** Two taps: the first one asks. No window in front of the page for that. */
export function CancelButton({ order }: { order: Order }) {
  const { orders } = useTheDesk();
  const [asked, setAsked] = useState(false);
  if (!order.can_cancel) return null;
  if (!asked) return <Button className="wide" onClick={() => setAsked(true)}>Cancel order</Button>;
  return (
    <div className="two">
      <Button onClick={() => setAsked(false)}>Keep it</Button>
      <Button className="firm" busy={orders.cancellingId === order.order_id} onClick={() => void orders.cancel(order.order_id)}>Yes, cancel it</Button>
    </div>
  );
}

/** The order on its way, moved by the live stream of the server. */
export function RoadSheet({ order, onAgain }: { order: Order; onAgain: () => void }) {
  const { orders } = useTheDesk();
  const at = ROAD.findIndex(({ status }) => status === order.status);
  const receipt = orders.receipts[order.order_id];
  return (
    <div className="part">
      <p className="soft">{isRunning(order) && <i className="dot" />}{order.restaurant.name}, {clockTime(order.placed_at)}</p>
      <StatusWord order={order} />
      {at >= 0 && <Progress order={order} />}
      {at >= 0 && <ul className="road scroll">{ROAD.map(({ status, word }, i) => <li key={status} className={i <= at ? 'on' : ''}><Tick on={i <= at} />{word}</li>)}</ul>}
      <p className="road-says">{statusWords(order.status).says}</p>
      <p className="soft">A simulated kitchen, faster than real life.</p>
      <details className="fold">
        <summary><Icon name="bill" />{rupees(order.total)}, what you ordered<Icon name="down" /></summary>
        <p className="soft">{itemsLine(order.items)}<br />Order number {order.order_id}</p>
        {receipt && <Checks receipt={receipt} />}
      </details>
      {orders.cancelRefusal && <p className="f-problem" role="alert">{orders.cancelRefusal.message}</p>}
      <div className="foot">{order.can_cancel ? <CancelButton key={order.order_id} order={order} /> : <Button className="firm wide" onClick={onAgain}>Order something else</Button>}</div>
    </div>
  );
}
