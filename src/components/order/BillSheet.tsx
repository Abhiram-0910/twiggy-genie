'use client';

import { useEffect, useRef, useState } from 'react';
import { useTheDesk } from '@/components/frame/DeskProvider';
import { apiFetch } from '@/components/lib/api';
import { refusalWords } from '@/components/lib/refusal-words';
import { longCheck, needsSecondYes, noteWords } from '@/components/lib/rule-words';
import { isFriendLine, type LiveBill } from '@/components/lib/till-state';
import { useWords } from '@/components/lib/use-language';
import { rupees } from '@/components/lib/words';
import { Button, LiveButton } from '@/components/parts/Button';
import { Icon } from '@/components/parts/Icon';
import { Roll } from '@/components/parts/Roll';
import { type Cart, KITCHEN_RECORD_FROM, type KitchenRecord, type Line, type Menu } from '@/contract';
import { STATUS_SECONDS } from '@/contract/policy';
import { readCheaperNote } from '@/domain/cheaper';
import { CANCEL_NOTE } from '@/domain/receipt';
import { Checks, NotKnown } from './Checks';
import { Lines } from './Lines';

type BillProps = { bill: LiveBill; checking: boolean; asksAgain: boolean };

/** The bill, built by the server from the data. The yes stands on it, so nobody says yes to something else. */
export function BillSheet({ bill, checking, asksAgain }: BillProps) {
  const { cart, hand, chat, group, sayYes } = useTheDesk();
  const t = useWords();
  const [showChecks, setShowChecks] = useState(false);
  const [menuCache, setMenuCache] = useState<{ restaurantId: string; dishes: Menu['dishes'] } | null>(null);
  const [swappingId, setSwappingId] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const { receipt } = bill;
  const now = checking && cart.cart ? cart.cart : receipt;
  const placing = cart.busy?.what === 'place' || chat.yesBusyReceiptId !== null;
  const busy = cart.busy !== null || chat.isBusy;
  const cheaperEntries = receipt.not_known
    .map((note) => ({ note, parsed: readCheaperNote(note) }))
    .filter((entry): entry is { note: string; parsed: NonNullable<ReturnType<typeof readCheaperNote>> } => Boolean(entry.parsed));

  useEffect(() => {
    if (!cheaperEntries.length) return;
    if (menuCache?.restaurantId === receipt.restaurant.restaurant_id) return;
    let cancelled = false;
    void apiFetch<Menu>(`/api/restaurants/${encodeURIComponent(receipt.restaurant.restaurant_id)}/menu`).then((res) => {
      if (!cancelled && res.ok) {
        setMenuCache({ restaurantId: receipt.restaurant.restaurant_id, dishes: res.dishes });
      }
    });
    return () => { cancelled = true; };
  }, [cheaperEntries.length, menuCache?.restaurantId, receipt.restaurant.restaurant_id]);
  // The group is read on its own. While it is behind, the lines come from the bill itself.
  const people = !checking && group.group?.total === receipt.total ? group.group.people : null;
  const reason = needsSecondYes(receipt, t);
  const passedCount = receipt.checks.filter((check) => check.passed).length;
  const failedChecks = receipt.checks.filter((check) => !check.passed);
  const checksSummary = checking
    ? t('Checking the new bill')
    : t('{passed} of {total} checks passed', { passed: passedCount, total: receipt.checks.length });

  function toggleChecks() {
    setShowChecks((prev) => {
      const next = !prev;
      if (next && scrollRef.current) scrollRef.current.scrollTop = 0;
      return next;
    });
  }

  async function updateRequests(line: Line, next: string[]): Promise<string | null> {
    const res = await apiFetch<Cart>('/api/cart', {
      method: 'PATCH',
      body: JSON.stringify({ dish_id: line.dish_id, quantity: line.quantity, kitchen_requests: next }),
    });
    if (!res.ok) return refusalWords(res.refusal, t);
    cart.hear(res);
    await hand.lookAgain();
    return null;
  }

  async function swapToCheaper(line: Line, cheaperDish: Menu['dishes'][number]) {
    if (swappingId || busy) return;
    setSwappingId(line.dish_id);
    const reqTexts = (line.kitchen_requests ?? []).map((r) => r.text);
    const addRes = await apiFetch<Cart>('/api/cart', {
      method: 'PATCH',
      body: JSON.stringify({
        dish_id: cheaperDish.dish_id,
        quantity: line.quantity,
        ...(reqTexts.length ? { kitchen_requests: reqTexts } : {}),
      }),
    });
    if (!addRes.ok) {
      setSwappingId(null);
      return;
    }
    const rmRes = await apiFetch<Cart>('/api/cart', {
      method: 'PATCH',
      body: JSON.stringify({ dish_id: line.dish_id, quantity: 0 }),
    });
    cart.hear(rmRes.ok ? rmRes : addRes);
    await hand.lookAgain();
    setSwappingId(null);
  }

  const menuDishes = menuCache?.restaurantId === receipt.restaurant.restaurant_id ? menuCache.dishes : [];
  const kitchenRecord = (receipt as { kitchen_record?: KitchenRecord | null }).kitchen_record
    ?? (receipt.restaurant as { kitchen_record?: KitchenRecord | null }).kitchen_record;
  const swaps = cheaperEntries.map(({ note, parsed }) => {
    const line = now.items.find((item) => !isFriendLine(item.name) && item.name === parsed.name && item.unit_price === parsed.price + parsed.less);
    const target = line
      ? menuDishes.find((d) => d.name === parsed.name && d.price === parsed.price && d.allowed && d.dish_id !== line.dish_id)
      : undefined;
    return { note, parsed, line, target };
  });

  return (
    <div className={`part ${checking ? 'checking' : ''}`} data-asks={asksAgain} data-show-checks={showChecks || undefined}>
      <p className="vh" role="status" aria-live="polite" aria-atomic="true">
        {!checking ? t('New bill: {total}', { total: rupees(receipt.total) }) : ''}
      </p>
      <div className="sheet-scroll" ref={scrollRef}>
        <h2>{receipt.restaurant.name}</h2>
        <p className="soft extra">{t('There in about {minutes} min', { minutes: receipt.delivery.eta_minutes })}{receipt.delivery.measured_to === 'city_middle' && <span className="far">{t(', measured to the middle of the city')}</span>}</p>
        <div className="bill-body">
          {showChecks && (
            <div className="low-only low-checks-panel">
              <Checks receipt={receipt} checking={checking} />
            </div>
          )}
          <Lines items={now.items} people={people} busy={busy} onChange={(line, quantity) => void hand.change(line, quantity)} onRequests={updateRequests} />
          <div className="total"><span>{t('Total, dishes only')}</span><Roll big>{rupees(now.total)}</Roll></div>
          <Checks receipt={receipt} checking={checking} />
          {!asksAgain && swaps.map(({ note, parsed, line, target }) => (
            <div className="honest-swap" key={note}>
              <span>{noteWords(note, t)}</span>
              {line && target && (
                <Button
                  className="firm"
                  disabled={busy || swappingId !== null}
                  busy={swappingId === line.dish_id}
                  onClick={() => void swapToCheaper(line, target)}
                >
                  {t('Switch to {price}', { price: rupees(parsed.price) })}
                </Button>
              )}
            </div>
          ))}
          {!asksAgain && receipt.not_known.includes(CANCEL_NOTE) && (
            <p className="soft honest-cancel">
              {t('Cancel at no cost up to {seconds} seconds after yes.', { seconds: STATUS_SECONDS.preparing })}
            </p>
          )}
          {!asksAgain && kitchenRecord && kitchenRecord.answered_deliveries >= KITCHEN_RECORD_FROM && (
            <p className="soft kitchen-record">
              {t('Demo record across {orders} answered orders: {right} of {dishes} dishes right, {kept} of {requests} requests kept.', {
                orders: kitchenRecord.answered_deliveries,
                right: kitchenRecord.dishes_right,
                dishes: kitchenRecord.dishes,
                kept: kitchenRecord.requests_kept,
                requests: kitchenRecord.requests,
              })}
            </p>
          )}
          {!asksAgain && <NotKnown notes={receipt.not_known} />}
        </div>
      </div>
      <div className="foot">
        {asksAgain ? (
          <>
            <p className="second" role="alert">{t('Nothing is ordered yet.')} {reason ? `${reason}${t.language === 'hi' ? '।' : '.'} ` : ''}{t('Order it anyway?')}</p>
            <div className="low-bar">
              <div className="low-only low-meta">
                <div className="low-total"><Roll>{rupees(now.total)}</Roll></div>
                <button type="button" className="btn low-checks-btn" aria-expanded={showChecks} onClick={toggleChecks}>
                  <span>{checksSummary}</span><Icon name="down" />
                </button>
              </div>
              <div className="two">
                <Button disabled={placing} onClick={() => void hand.lookAgain()}>{t('Change it')}</Button>
                <LiveButton ready busy={placing} onClick={() => sayYes(bill)}>{t('Order anyway')}</LiveButton>
              </div>
            </div>
          </>
        ) : (
          <>
            {!checking && failedChecks.length > 0 && (
              <p className="low-only low-fail" role="alert">{failedChecks.map((check) => longCheck(check, receipt, t)).join(' · ')}</p>
            )}
            <div className="low-bar">
              <div className="low-only low-meta">
                <div className="low-total"><Roll>{rupees(now.total)}</Roll></div>
                <button type="button" className="btn low-checks-btn" aria-expanded={showChecks} onClick={toggleChecks}>
                  <span>{checksSummary}</span><Icon name="down" />
                </button>
              </div>
              <LiveButton className="wide" ready={!checking} busy={placing} disabled={checking || (busy && !placing)} onClick={() => sayYes(bill)}>
                {checking ? t('Checking the new bill') : t('Yes, order for {total}', { total: rupees(receipt.total) })}
              </LiveButton>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
