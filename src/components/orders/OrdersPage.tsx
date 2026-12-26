'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Ideas } from '@/components/browse/Ideas';
import { useTheDesk } from '@/components/frame/DeskProvider';
import { Frame } from '@/components/frame/Frame';
import { useGate } from '@/components/frame/use-gate';
import { newestOf } from '@/components/lib/newest-order';
import { ownLines } from '@/components/lib/use-hand';
import { useWords } from '@/components/lib/use-language';
import { refusalWords } from '@/components/lib/refusal-words';
import { dayAndTime, isRunning, itemsLine, rupees, statusWords } from '@/components/lib/words';
import { LoginEnded, Notice } from '@/components/order/Notices';
import { Button } from '@/components/parts/Button';
import { Genie } from '@/components/parts/Genie';
import { Wait } from '@/components/parts/Wait';
import type { Order } from '@/contract';
import { OrderTicket } from './OrderTicket';

/** "Again" puts every dish through the rules of today. What is not possible any more is said with its reason. */
function Again({ order }: { order: Order }) {
  const { hand, cart } = useTheDesk();
  const t = useWords();
  const router = useRouter();
  const [missing, setMissing] = useState<string[] | null>(null);
  /** The kitchen of the dishes that would go. */
  const [losing, setLosing] = useState<string | null>(null);
  async function run(sure = false) {
    setMissing(null);
    setLosing(null);
    const now = cart.cart ?? await cart.load();
    if (!now) return setMissing([t('I cannot see what is in your cart right now. Please try again.')]);
    if (!sure && ownLines(now).length) return setLosing(now.restaurant?.name ?? t('a kitchen'));
    const res = await hand.again(order.items);
    if (res.added) router.push('/order');
    else setMissing(res.missing);
  }
  return (
    <div className="actions" style={{ flex: 'none', paddingBottom: '.25rem' }}>
      <Button className="firm" busy={cart.busy !== null} onClick={() => void run()}>{t('Order this again')}</Button>
      {losing && (
        <Notice title={t('Your cart is not empty')} alert>
          <p>{t('It holds dishes from {place}. This order would take their place.', { place: losing })}</p>
          <div className="actions"><Button className="firm" onClick={() => void run(true)}>{t('Replace the cart')}</Button><Button onClick={() => setLosing(null)}>{t('Keep it')}</Button></div>
        </Notice>
      )}
      {missing && <Notice title={t('Not possible today')} alert>{missing.map((why) => <p key={why}>{why}</p>)}</Notice>}
    </div>
  );
}

function Empty() {
  const t = useWords();
  const router = useRouter();
  return (
    <Frame
      label={t('Dishes for now')}
      stage={<section className="view page"><h1 className="big">{t('No orders yet')}</h1><p className="lead">{t('Your first one will stand here, with its bill and where it is.')}</p><Genie className="after" /></section>}
      sheet={<div className="part"><Ideas bill onAdded={() => router.push('/order')} /><div className="foot"><Link className="btn firm wide" href="/order">{t('Tell Genie what you want')}</Link><Link className="btn wide" href="/browse">{t('Browse kitchens')}</Link></div></div>}
    />
  );
}

export function OrdersPage() {
  const desk = useTheDesk();
  const t = useWords();
  const gate = useGate('Your orders');
  const { orders: rows, problem, load } = desk.history;
  const { loadPeople, orders: moved } = desk.orders;
  const list = rows?.map((row) => { const heard = moved[row.order_id]; return heard ? newestOf(row, heard) : row; });
  const [picked, setPicked] = useState<string | null>(null);
  const shown = list?.find(({ order_id }) => order_id === picked) ?? list?.find(isRunning) ?? list?.[0];
  const shownId = shown?.order_id;
  useEffect(() => {
    if (shownId) loadPeople(shownId);
  }, [shownId, loadPeople]);

  if (gate) return gate;
  if (list && !shown) return <Empty />;
  const rest = list ?? [];
  const running = rest.filter(isRunning).length;
  return (
    <Frame
      label={t('All orders')} long
      stage={(
        <section className="view page">
          <h1 className="big">{shown ? shown.restaurant.name : t('Your orders')}</h1>
          <div className="scroll stack" key={shownId}>
            {shown ? <OrderTicket order={shown} />
              : !problem ? <Wait label={t('Looking for your orders')} slowText={t('Still looking for your orders, one moment.')} />
                : problem.code === 'UNAUTHENTICATED' ? <LoginEnded />
                  : <Notice title={t('Your orders did not load')} alert><p>{refusalWords(problem, t)}</p><div className="actions"><Button className="firm" onClick={() => void load()}>{t('Try again')}</Button></div></Notice>}
          </div>
          {shown && !isRunning(shown) && <Again key={shownId} order={shown} />}
        </section>
      )}
      sheet={(
        <div className="part">
          <div className="sheet-scroll">
            <h2>{t('Your orders')}</h2>
            <p className="soft">{list && `${t.count(rest.length, '{count} order', '{count} orders')}${running ? t(', {count} on the way', { count: running }) : ''}`}</p>
            <ul className="scroll rows">
              {rest.map((order) => (
                <li key={order.order_id}>
                  <button type="button" className="pick-row" aria-current={order.order_id === shownId || undefined} onClick={() => setPicked(order.order_id)}>
                    <span><b className="two-lines">{isRunning(order) && <i className="dot" />}{itemsLine(order.items)}</b><small className="soft">{order.restaurant.name}, {dayAndTime(order.placed_at, t)}</small><small className="soft">{statusWords(order.status, t).word}</small></span>
                    <b>{rupees(order.total)}</b>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    />
  );
}
