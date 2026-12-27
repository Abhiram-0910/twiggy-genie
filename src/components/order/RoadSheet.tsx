'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useTheDesk } from '@/components/frame/DeskProvider';
import { cancelSecondsNow } from '@/components/lib/newest-order';
import { useWords } from '@/components/lib/use-language';
import { refusalWords } from '@/components/lib/refusal-words';
import { clockTime, isRunning, itemsLine, reachedAt, reachedLine, ROAD, rupees, statusWords } from '@/components/lib/words';
import { Button } from '@/components/parts/Button';
import { Icon, Tick } from '@/components/parts/Icon';
import { Roll } from '@/components/parts/Roll';
import type { Order, PromisedOrder } from '@/contract';
import { OrderCases } from '@/components/orders/OrderCases';
import { Checks } from './Checks';
import { OrderChoiceButtons, OrderPromises } from './OrderPromises';

/** The status as one big word. Its letters turn over when the word changes. */
export const StatusWord = ({ order }: { order: Order }) => {
  const t = useWords();
  const { word } = statusWords(order.status, t);
  // The letters of Hindi and Telugu join, so a word is never cut there.
  const letters = t.language === 'en' ? [...word] : [word];
  const [first] = useState(word);
  return <div className={`word big ${word.length > 9 ? 'long' : ''} ${word === first ? '' : 'turns'}`} role="status" aria-label={word} key={word}>{letters.map((letter, i) => <span key={i} aria-hidden="true" style={{ '--i': i } as React.CSSProperties}>{letter}</span>)}</div>;
};
export const Progress = ({ order }: { order: Order }) => {
  const at = ROAD.findIndex(({ status }) => status === order.status);
  return <div className="prog" aria-hidden="true">{ROAD.map(({ status }, i) => <i key={status} className={i <= at ? 'on' : ''} />)}</div>;
};

/** Two taps: the first one asks. No window in front of the page for that. */
export function CancelButton({ order }: { order: Order }) {
  const { orders } = useTheDesk();
  const t = useWords();
  const [asked, setAsked] = useState(false);
  if (!order.can_cancel) return null;
  if (!asked) return <Button className="wide" onClick={() => setAsked(true)}>{t('Cancel order')}</Button>;
  return (
    <div className="two">
      <Button onClick={() => setAsked(false)}>{t('Keep it')}</Button>
      <Button className="firm" busy={orders.cancellingId === order.order_id} onClick={() => void orders.cancel(order.order_id)}>{t('Yes, cancel it')}</Button>
    </div>
  );
}

/** Counts down between two news of the server. Only the text: whether an order can still be cancelled, the server decides. */
export function CancelLeft({ order }: { order: Order }) {
  const t = useWords();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const seconds = cancelSecondsNow(order, now);
  return seconds !== null && <p className="soft cancel-left">{t('{seconds} seconds left to cancel at no cost.', { seconds })}</p>;
}

/** The order on its way, moved by the live stream of the server. */
export function RoadSheet({ order, onAgain }: { order: PromisedOrder; onAgain: () => void }) {
  const { orders } = useTheDesk();
  const t = useWords();
  const at = ROAD.findIndex(({ status }) => status === order.status);
  const receipt = orders.receipts[order.order_id];
  const waitingForYou = order.waiting_for === 'you';
  return (
    <div className="part">
      <div className="sheet-scroll">
        <p className="soft">{isRunning(order) && <i className="dot" />}{order.restaurant.name}, {clockTime(order.placed_at, t)}</p>
        <StatusWord order={order} />
        {at >= 0 && <Progress order={order} />}
        {at >= 0 && <ul className="road scroll">{ROAD.map(({ status, word }, i) => <li key={status} className={i <= at ? 'on' : ''}><Tick on={i <= at} />{t(word)}<time>{reachedAt(order, status, t)}</time></li>)}</ul>}
        <p className="road-says">{statusWords(order.status, t).says}</p>
        <p className="soft">{t('A simulated kitchen, faster than real life.')}</p>
        {!waitingForYou && <CancelLeft order={order} />}
        <OrderPromises order={order} showInlineChoice={false} />
        {order.status === 'DELIVERED' && (
          <>
            <OrderCases order={order} />
            <p className="soft">
              {t('Want to order from Claude next time?')}{' '}
              <Link href="/assistants" className="quiet-link">{t('Connect an assistant')}</Link>
            </p>
          </>
        )}
        <details className="fold">
          <summary><Icon name="bill" />{t('{total}, what you ordered', { total: rupees(order.total) })}<Icon name="down" /></summary>
          <p className="soft">{itemsLine(order.items)}<br />{t('Order number {id}', { id: order.order_id })}<br />{reachedLine(order, t)}</p>
          {receipt && <Checks receipt={receipt} />}
        </details>
        {orders.cancelRefusal && <p className="f-problem" role="alert">{refusalWords(orders.cancelRefusal, t)}</p>}
      </div>
      <div className="foot">
        {waitingForYou ? (
          <OrderChoiceButtons order={order} />
        ) : (
          <div className="low-bar">
            <div className="low-only low-meta"><div className="low-total"><Roll>{rupees(order.total)}</Roll></div></div>
            {order.can_cancel ? <CancelButton key={order.order_id} order={order} /> : <Button className="firm wide" onClick={onAgain}>{t('Order something else')}</Button>}
          </div>
        )}
      </div>
    </div>
  );
}
