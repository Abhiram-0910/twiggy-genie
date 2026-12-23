'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useTheDesk } from '@/components/frame/DeskProvider';
import { Frame } from '@/components/frame/Frame';
import { needsCity } from '@/components/frame/use-enter';
import { refusalWords } from '@/components/lib/refusal-words';
import { dayAndTime, isRunning, itemsLine, many, rupees, statusWords } from '@/components/lib/words';
import { LoginEnded, Notice } from '@/components/order/Notices';
import { StartWithCity } from '@/components/order/StartWithCity';
import { Button } from '@/components/parts/Button';
import { Genie } from '@/components/parts/Genie';
import type { Order } from '@/contract';
import { OrderTicket } from './OrderTicket';

/** "Again" puts every dish through the rules of today. What is not possible any more is said with its reason. */
function Again({ order }: { order: Order }) {
  const { hand, cart } = useTheDesk();
  const router = useRouter();
  const [missing, setMissing] = useState<string[] | null>(null);
  async function run() {
    setMissing(null);
    const res = await hand.again(order.items);
    if (res.added) router.push('/');
    else setMissing(res.missing);
  }
  return (
    <>
      <Button className="firm" busy={cart.busy !== null} onClick={() => void run()}>Order this again</Button>
      {missing && <Notice title="Not possible today" alert>{missing.map((why) => <p key={why}>{why}</p>)}</Notice>}
    </>
  );
}

function Empty() {
  return (
    <Frame
      label="What now"
      stage={<section className="view page"><h1 className="big">No orders yet</h1><p className="lead">Your first one will stand here, with its bill and where it is.</p><Genie className="empty-genie" /></section>}
      sheet={<div className="part"><h2>Start with a sentence</h2><p className="soft">Or look at the kitchens near you and pick by hand.</p><div className="foot"><Link className="btn firm wide" href="/">Tell Genie what you want</Link><Link className="btn wide" href="/browse">Browse kitchens</Link></div></div>}
    />
  );
}

export function OrdersPage() {
  const desk = useTheDesk();
  const { orders: rows, problem, load } = desk.history;
  const { loadPeople, orders: moved } = desk.orders;
  const list = rows?.map((row) => moved[row.order_id] ?? row);
  const [picked, setPicked] = useState<string | null>(null);
  const shown = list?.find(({ order_id }) => order_id === picked) ?? list?.find(isRunning) ?? list?.[0];
  const shownId = shown?.order_id;
  useEffect(() => {
    if (shownId) loadPeople(shownId);
  }, [shownId, loadPeople]);

  if (needsCity(desk)) return <StartWithCity title="No orders yet" />;
  if (list && !shown) return <Empty />;
  const rest = list ?? [];
  const running = rest.filter(isRunning).length;
  return (
    <Frame
      label="All orders"
      stage={(
        <section className="view page">
          <h1 className="big">{shown ? shown.restaurant.name : 'Your orders'}</h1>
          <div className="scroll stack" key={shownId}>
            {shown ? <><OrderTicket order={shown} />{!isRunning(shown) && <div className="actions"><Again order={shown} /></div>}</>
              : !problem ? <p className="wait" role="status">Looking for your orders</p>
                : problem.code === 'UNAUTHENTICATED' ? <LoginEnded />
                  : <Notice title="Your orders did not load" alert><p>{refusalWords(problem)}</p><div className="actions"><Button className="firm" onClick={() => void load()}>Try again</Button></div></Notice>}
          </div>
        </section>
      )}
      sheet={(
        <div className="part">
          <h2>Your orders</h2>
          <p className="soft">{list && `${many(rest.length, 'order')}${running ? `, ${running} on the way` : ''}`}</p>
          <ul className="scroll rows">
            {rest.map((order) => (
              <li key={order.order_id}>
                <button type="button" className="pick-row" aria-current={order.order_id === shownId || undefined} onClick={() => setPicked(order.order_id)}>
                  <span><b>{isRunning(order) && <i className="dot" />}{itemsLine(order.items)}</b><small className="soft">{order.restaurant.name}, {dayAndTime(order.placed_at)}</small><small className="soft">{statusWords(order.status).word}</small></span>
                  <b>{rupees(order.total)}</b>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    />
  );
}
