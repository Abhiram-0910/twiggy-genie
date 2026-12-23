'use client';

import { type CSSProperties, type ReactNode, useEffect, useRef } from 'react';
import type { Order } from '@/contract';
import { Bill } from './Bill';
import { BillLine, BillTable } from './BillTable';
import { CartBill } from './CartBill';
import { CartTools } from './CartTools';
import type { LiveBill } from './lib/till-state';
import type { ChatOrders } from './lib/use-chat-orders';
import type { OrderDesk } from './lib/use-order-desk';
import { OrderRoad, STOPS } from './OrderRoad';
import { YesDock } from './YesDock';

/** The bar with the yes button at the bottom of a phone, with some air. */
const DOCK_PX = 110;

type TillProps = {
  desk: OrderDesk;
  orders: ChatOrders;
  bill: LiveBill | null;
  gone: 'expired' | 'changed' | null;
  busy: boolean;
  /** Genie waits for an answer above the bill, so the page stays there. */
  asking: boolean;
  /** Genie works on the very first answer. The till waits empty for its bill. */
  firstAnswer: boolean;
  placing: boolean;
  printMs: number;
  onYes: (bill: LiveBill) => void;
  onSecondYes: (confirmationId: string) => void;
  onQty: (dishId: string, quantity: number) => void;
};

export function Till(props: TillProps) {
  const { desk, orders, bill, busy, asking } = props;
  const till = useRef<HTMLDivElement>(null);
  const billId = bill?.id;

  // On a phone the page moves just far enough to show every check above the yes button.
  useEffect(() => {
    if (!billId || asking || !window.matchMedia('(max-width: 900px)').matches) return;
    let bottom = DOCK_PX;
    const checks = till.current?.querySelector<HTMLElement>('.checks');
    if (!checks) return;
    bottom += checks.offsetHeight;
    // offsetTop knows nothing of the paper that is still moving.
    for (let el: HTMLElement | null = checks; el; el = el.offsetParent as HTMLElement | null) bottom += el.offsetTop;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (bottom > window.scrollY + window.innerHeight) window.scrollTo({ top: bottom - window.innerHeight, behavior: still ? 'auto' : 'smooth' });
  }, [billId, busy, asking]);

  const filled = Boolean(desk.cart?.items.length || desk.hostGroup);
  const order = !bill && !filled && orders.inTill ? orders.orders[orders.inTill] : undefined;
  const others = Object.values(orders.orders).filter(({ order_id }) => order_id !== order?.order_id);

  return (
    <aside aria-label="Live cart" className="till-place">
      <div className="till" ref={till} style={{ '--print': `${props.printMs}ms` } as CSSProperties}>
        <div className="slot" aria-hidden="true" />
        {bill ? <BillView {...props} bill={bill} /> : order ? <OrderView order={order} orders={orders} />
          : props.firstAnswer ? null : filled ? <CartView {...props} /> : <EmptyView desk={desk} />}
        {others.length > 0 && (
          <ul className="till-tools" aria-label="Your other orders">
            {others.map((other) => (
              <li key={other.order_id}>
                <b>{other.restaurant.name}, ₹{other.total}:</b> {STOPS.find(({ status }) => status === other.status)?.label ?? 'Cancelled'}
                <span className="mono-id block">Order {other.order_id}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </aside>
  );
}

function BillView({ desk, bill, busy, placing, onYes, onSecondYes, onQty }: TillProps & { bill: LiveBill }) {
  const second = bill.from === 'hand' && desk.secondQuestion
    ? { refusal: desk.secondQuestion, onYes: onSecondYes, onHold: desk.cancelSecondQuestion }
    : null;
  return (
    <>
      <div className="feed">
        <Bill
          key={bill.id} id={bill.id} receipt={bill.receipt} expiresAt={bill.expires_at} prints
          updatingDishId={desk.updatingDishId} onQty={onQty}
        />
      </div>
      <YesDock key={`yes-${bill.id}`} total={bill.receipt.total} placing={placing} busy={busy} second={second} onYes={() => onYes(bill)} />
      <details className="fold till-tools">
        <summary>Limits and group order</summary>
        <div className="grid gap-3"><CartTools desk={desk} main={false} /></div>
      </details>
    </>
  );
}

function CartView({ desk, gone, onQty }: TillProps) {
  return (
    <>
      <div className="feed"><CartBill desk={desk} onQty={onQty} /></div>
      <div className="till-tools">
        {gone && (
          <p role="status" className="font-semibold">
            {gone === 'expired' ? 'That bill has expired, so it can no longer be ordered.' : 'The cart has changed since this bill, so it can no longer be ordered.'}
            {' '}Preview the order again.
          </p>
        )}
        <CartTools desk={desk} main />
      </div>
    </>
  );
}

function OrderView({ order, orders }: { order: Order; orders: ChatOrders }) {
  const receipt = orders.receipts[order.order_id];
  const cancelled = order.status === 'CANCELLED';
  return (
    <>
      <div className="feed">
        <div className={`stamp ${cancelled ? 'off' : ''}`} aria-hidden="true" key={cancelled ? 'off' : 'on'}>{cancelled ? 'Cancelled' : 'Placed'}</div>
        {receipt ? <Bill id={order.order_id} receipt={receipt} placed /> : (
          <section aria-label="Your order" className="bill">
            <h2>{order.restaurant.name}</h2>
            <BillTable total={order.total}>
              {order.items.map((line) => <BillLine key={line.name} line={line} />)}
            </BillTable>
          </section>
        )}
      </div>
      <OrderRoad
        order={order} people={orders.people[order.order_id]}
        cancelling={orders.cancellingId === order.order_id} onCancel={(id) => void orders.cancel(id)}
      />
    </>
  );
}

function EmptyView({ desk }: { desk: OrderDesk }) {
  const paper = (children: ReactNode) => <div className="feed"><section aria-label="Your cart" className="bill">{children}</section></div>;
  if (desk.cartLoading && !desk.cart) return paper(<p>Loading cart…</p>);
  if (!desk.cart && desk.cartError) {
    return paper(
      <div role="alert">
        <b>Could not load cart</b>
        <p>{desk.cartError.message}</p>
        <button type="button" onClick={() => void desk.retryCart()} className="btn-quiet mt-3 mb-2">Retry cart</button>
      </div>,
    );
  }
  return paper(<><h2>Your bill</h2><p className="mt-2">No dishes added yet. The bill with every check comes out here.</p></>);
}
