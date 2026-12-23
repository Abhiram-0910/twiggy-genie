import type { CSSProperties } from 'react';
import type { Order, OrderStatus, PersonBill } from '@/contract';
import { Scooter } from './Scooter';

export const STOPS: { status: OrderStatus; label: string }[] = [
  { status: 'PLACED', label: 'Placed' },
  { status: 'ACCEPTED', label: 'Accepted' },
  { status: 'PREPARING', label: 'Preparing' },
  { status: 'OUT_FOR_DELIVERY', label: 'Out for delivery' },
  { status: 'DELIVERED', label: 'Delivered' },
];

export const newsOf = ({ status, restaurant }: Order): string => ({
  PLACED: `Placed. Waiting for ${restaurant.name}`,
  ACCEPTED: `Accepted by ${restaurant.name}`,
  PREPARING: 'Your food is being cooked',
  OUT_FOR_DELIVERY: 'Out for delivery',
  DELIVERED: 'Delivered',
  CANCELLED: 'Status: Cancelled',
})[status];

type OrderRoadProps = {
  order: Order;
  people?: PersonBill[];
  cancelling: boolean;
  onCancel: (orderId: string) => void;
};

/** The way of a placed order. Everything here comes from the status stream of the server. */
export function OrderRoad({ order, people, cancelling, onCancel }: OrderRoadProps) {
  const at = STOPS.findIndex(({ status }) => status === order.status);
  const next = STOPS.find(({ status }) => status === order.next_status);
  const placed = new Date(order.placed_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
  return (
    <div className="road">
      {at >= 0 && (
        <>
          <div className="track">
            <div className="ride" style={{ '--at': at } as CSSProperties}>
              <Scooter rolls={order.status !== 'DELIVERED'} />
            </div>
          </div>
          <ol className="stops">
            {STOPS.map(({ status, label }, i) => (
              <li key={status} aria-current={i === at ? 'step' : undefined} className={i < at ? 'past' : ''}>{label}</li>
            ))}
          </ol>
        </>
      )}
      <p className="road-now" aria-live="polite">{newsOf(order)}</p>
      <div className="text-[15px] leading-snug">
        {next && order.seconds_to_next !== null && <p>Next: {next.label.toLowerCase()}, in about {order.seconds_to_next} seconds.</p>}
        <p>Simulated kitchen, faster than real life.</p>
        <p className="mt-2">
          Order <span className="mono-id">{order.order_id}</span>, placed at {placed}
          {at >= 0 && `, ${order.eta_minutes} minutes to ${order.address ?? 'the middle of the city'}`}
        </p>
        {people && people.length > 0 && (
          <details className="fold" open>
            <summary>Who ordered what</summary>
            <ul>
              {people.map((person) => (
                <li key={person.number}>
                  <b>{person.name ?? person.label}, ₹{person.total}:</b>{' '}
                  {person.lines.map((line) => `${line.quantity} x ${line.name}`).join(', ') || 'no dishes'}
                </li>
              ))}
            </ul>
          </details>
        )}
        {order.can_cancel && (
          <button type="button" disabled={cancelling} aria-busy={cancelling} onClick={() => onCancel(order.order_id)} className="btn-danger mt-3 mb-2">
            {cancelling ? 'Cancelling…' : 'Cancel order'}
          </button>
        )}
      </div>
    </div>
  );
}
