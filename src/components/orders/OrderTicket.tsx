'use client';

import { useTheDesk } from '@/components/frame/DeskProvider';
import { dayAndTime, isRunning, rupees, statusWords } from '@/components/lib/words';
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
  if (!people || people.length < 2) return <div className="columns">{order.items.map(line)}</div>;
  return people.filter(({ lines }) => lines.length > 0).map((person) => (
    <div key={person.number}>
      <p className="person"><span>{person.number === 0 ? 'You' : person.name ?? person.label}</span><span>{rupees(person.total)}</span></p>
      <div className="columns">{person.lines.map(line)}</div>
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
          <p className="soft"><i className="dot" />{order.restaurant.name}</p>
          <StatusWord order={order} />
          <Progress order={order} />
          <p>{says} <span className="soft">A simulated kitchen, faster than real life.</span></p>
          {orders.cancelRefusal && <p className="f-problem" role="alert">{orders.cancelRefusal.message}</p>}
          <CancelButton key={order.order_id} order={order} />
        </div>
      ) : <p className="lead">{word}. {says}</p>}
      <dl className="facts-grid">
        <div><dt>Order number</dt><dd>{order.order_id}</dd></div>
        <div><dt>Ordered</dt><dd>{dayAndTime(order.placed_at)}</dd></div>
        <div><dt>Total</dt><dd>{rupees(order.total)}</dd></div>
        <div><dt>{running ? 'Time it needs' : 'Time it needed'}</dt><dd>About {order.eta_minutes} min</dd></div>
        {order.address && <div><dt>Brought to</dt><dd>{order.address}</dd></div>}
      </dl>
      <div><Dishes order={order} /></div>
      {receipt && <div><p className="q">What was checked</p><Checks receipt={receipt} /></div>}
    </>
  );
}
