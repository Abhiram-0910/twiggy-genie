'use client';

import { useTheDesk } from '@/components/frame/DeskProvider';
import { useWords } from '@/components/lib/use-language';
import { refusalWords } from '@/components/lib/refusal-words';
import { clockTime, dayAndTime, isRunning, reachedLine, rupees, statusWords } from '@/components/lib/words';
import { Checks } from '@/components/order/Checks';
import { OrderPromises } from '@/components/order/OrderPromises';
import { CancelButton, Progress, StatusWord } from '@/components/order/RoadSheet';
import { Sticker } from '@/components/parts/Sticker';
import { OrderMap } from '@/components/track/OrderMap';
import { useTrack } from '@/components/track/use-track';
import type { Order, PromisedOrder } from '@/contract';
import { secondsToCancel } from '@/domain/status';
import { OrderCases } from './OrderCases';

/** What was ordered, with the kitchen's price of that day. In a group the lines stand below the person. */
function Dishes({ order }: { order: Order }) {
  const { orders } = useTheDesk();
  const t = useWords();
  const people = orders.people[order.order_id];
  const line = ({ dish_id, name, quantity, unit_price }: Order['items'][number]) => (
    <div className="d" key={dish_id + name}>
      <div className="pic"><Sticker dish={name} /></div>
      <div><b>{name}</b><p>{t('{quantity} at {price}', { quantity, price: rupees(unit_price) })}</p></div>
      <b>{rupees(quantity * unit_price)}</b>
    </div>
  );
  if (!people || people.length < 2) return order.items.map(line);
  return people.filter(({ lines }) => lines.length > 0).map((person) => (
    <div key={person.number}>
      <p className="person"><span>{person.number === 0 ? t('You') : person.name ?? person.label}</span><span>{rupees(person.total)}</span></p>
      {person.lines.map(line)}
    </div>
  ));
}

/** One order in full. Bright while it is on its way, dark when it is history. */
export function OrderTicket({ order }: { order: PromisedOrder }) {
  const { orders } = useTheDesk();
  const t = useWords();
  const running = isRunning(order);
  const trackOrder = order.status !== 'CANCELLED' ? order : null;
  const trackState = useTrack(trackOrder);
  const hasMap = Boolean(trackOrder && trackState.track?.places && trackState.track.status !== 'CANCELLED');
  const receipt = orders.receipts[order.order_id];
  const { word, says } = statusWords(order.status, t);
  const waitingForYou = order.waiting_for === 'you';
  const cancelSeconds = secondsToCancel(order);
  return (
    <>
      {running ? (
        <div className="ticket paper">
          <p className="soft"><i className="dot" />{t('Ordered at {time}', { time: clockTime(order.placed_at, t) })}</p>
          <StatusWord order={order} />
          <Progress order={order} />
          <p>{says} <span className="soft">{t('A simulated kitchen, faster than real life.')}</span></p>
          {!waitingForYou && cancelSeconds !== null && (
            <p className="soft cancel-left">{t('{seconds} seconds left to cancel at no cost.', { seconds: cancelSeconds })}</p>
          )}
          {orders.cancelRefusal && <p className="f-problem" role="alert">{refusalWords(orders.cancelRefusal, t)}</p>}
          <OrderPromises order={order} />
          {!waitingForYou && <CancelButton key={order.order_id} order={order} />}
        </div>
      ) : (
        <>
          <p className="lead">{word}{t.language === 'hi' ? '।' : '.'} {says}</p>
          <OrderPromises order={order} />
          <OrderCases order={order} />
        </>
      )}
      {hasMap && trackOrder && <OrderMap order={trackOrder} trackState={trackState} compact />}
      <dl className="facts-grid">
        <div><dt>{t('Ordered')}</dt><dd>{dayAndTime(order.placed_at, t)}</dd></div>
        <div><dt>{t('Total')}</dt><dd>{rupees(order.total)}</dd></div>
        <div><dt>{t(running ? 'Time it needs' : 'Time it needed')}</dt><dd>{t('About {minutes} min', { minutes: order.eta_minutes })}</dd></div>
        {order.status_history && <div className="full"><dt>{t('So far')}</dt><dd>{reachedLine(order, t)}</dd></div>}
        {order.address && <div className="full"><dt>{t('Brought to')}</dt><dd>{order.address}</dd></div>}
        <div className="full"><dt>{t('Order number')}</dt><dd>{order.order_id}</dd></div>
      </dl>
      <div><Dishes order={order} /></div>
      {receipt && <div><p className="q">{t('What was checked')}</p><Checks receipt={receipt} /></div>}
    </>
  );
}
