'use client';

import { useTheDesk } from '@/components/frame/DeskProvider';
import { clockTime, dayAndTime, isRunning, rupees, statusWords } from '@/components/lib/words';
import { Checks } from '@/components/order/Checks';
import { CancelButton, Progress, StatusWord } from '@/components/order/RoadSheet';
import { Sticker } from '@/components/parts/Sticker';
import type { Order } from '@/contract';

/** What was ordered, with the kitchen's price of that day. In a group the lines stand below the person. */
function Dishes({ order }: { order: Order }) {
  const { orders } = useTheDesk();
  const people = orders.people[order.order_id];
  const line = ({ dish_id, name, quantity, unit_price }: Order['items'][number]) => (
    <div className="d" key={dish_id + name}>
      <div className="pic"><Sticker dish={name} /></div>
      <div><b>{name}</b><p>{quantity} at {rupees(unit_price)}</p></div>
      <b>{rupees(quantity * unit_price)}</b>
    </div>
  );
  if (!people || people.length < 2) return order.items.map(line);
  return people.filter(({ lines }) => lines.length > 0).map((person) => (
    <div key={person.number}>
      <p className="person"><span>{person.number === 0 ? 'You' : person.name ?? person.label}</span><span>{rupees(person.total)}</span></p>
      {person.lines.map(line)}
    </div>
  ));
}

/** One order in full. Bright while it is on its way, dark when it is history. */
export function OrderTicket({ order }: { order: Order }) {
  const { orders } = useTheDesk();
  const running = isRunning(order);
  const receipt = orders.receipts[order.order_id];
  const { word, says } = statusWords(order.status);
  return (
    <>
      {running ? (
        <div className="ticket paper">
          <p className="soft"><i className="dot" />Ordered at {clockTime(order.placed_at)}</p>
          <StatusWord order={order} />
          <Progress order={order} />
          <p>{says} <span className="soft">A simulated kitchen, faster than real life.</span></p>
          {orders.cancelRefusal && <p className="f-problem" role="alert">{orders.cancelRefusal.message}</p>}
          <CancelButton key={order.order_id} order={order} />
        </div>
      ) : <p className="lead">{word}. {says}</p>}
      <dl className="facts-grid">
        <div><dt>Ordered</dt><dd>{dayAndTime(order.placed_at)}</dd></div>
        <div><dt>Total</dt><dd>{rupees(order.total)}</dd></div>
        <div><dt>{running ? 'Time it needs' : 'Time it needed'}</dt><dd>About {order.eta_minutes} min</dd></div>
        {order.address && <div className="full"><dt>Brought to</dt><dd>{order.address}</dd></div>}
        <div className="full"><dt>Order number</dt><dd>{order.order_id}</dd></div>
      </dl>
      <div><Dishes order={order} /></div>
      {receipt && <div><p className="q">What was checked</p><Checks receipt={receipt} /></div>}
    </>
  );
}
