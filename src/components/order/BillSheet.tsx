'use client';

import { useRef, useState } from 'react';
import { useTheDesk } from '@/components/frame/DeskProvider';
import { apiFetch } from '@/components/lib/api';
import { refusalWords } from '@/components/lib/refusal-words';
import { longCheck, needsSecondYes } from '@/components/lib/rule-words';
import type { LiveBill } from '@/components/lib/till-state';
import { useWords } from '@/components/lib/use-language';
import { rupees } from '@/components/lib/words';
import { Button, LiveButton } from '@/components/parts/Button';
import { Icon } from '@/components/parts/Icon';
import { Roll } from '@/components/parts/Roll';
import type { Cart, Line } from '@/contract';
import { Checks, NotKnown } from './Checks';
import { Lines } from './Lines';

type BillProps = { bill: LiveBill; checking: boolean; asksAgain: boolean };

/** The bill, built by the server from the data. The yes stands on it, so nobody says yes to something else. */
export function BillSheet({ bill, checking, asksAgain }: BillProps) {
  const { cart, hand, chat, group, sayYes } = useTheDesk();
  const t = useWords();
  const [showChecks, setShowChecks] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const { receipt } = bill;
  const now = checking && cart.cart ? cart.cart : receipt;
  const placing = cart.busy?.what === 'place' || chat.yesBusyReceiptId !== null;
  const busy = cart.busy !== null || chat.isBusy;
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
