import { useTheDesk } from '@/components/frame/DeskProvider';
import { needsSecondYes } from '@/components/lib/rule-words';
import type { LiveBill } from '@/components/lib/till-state';
import { useWords } from '@/components/lib/use-language';
import { rupees } from '@/components/lib/words';
import { Button, LiveButton } from '@/components/parts/Button';
import { Roll } from '@/components/parts/Roll';
import { Checks, NotKnown } from './Checks';
import { Lines } from './Lines';

type BillProps = { bill: LiveBill; checking: boolean; asksAgain: boolean };

/** The bill, built by the server from the data. The yes stands on it, so nobody says yes to something else. */
export function BillSheet({ bill, checking, asksAgain }: BillProps) {
  const { cart, hand, chat, group, sayYes } = useTheDesk();
  const t = useWords();
  const { receipt } = bill;
  const now = checking && cart.cart ? cart.cart : receipt;
  const placing = cart.busy?.what === 'place' || chat.yesBusyReceiptId !== null;
  const busy = cart.busy !== null || chat.isBusy;
  // The group is read on its own. While it is behind, the lines come from the bill itself.
  const people = !checking && group.group?.total === receipt.total ? group.group.people : null;
  const reason = needsSecondYes(receipt, t);
  return (
    <div className={`part ${checking ? 'checking' : ''}`} data-asks={asksAgain}>
      <h2>{receipt.restaurant.name}</h2>
      <p className="soft extra">{t('There in about {minutes} min', { minutes: receipt.delivery.eta_minutes })}{receipt.delivery.measured_to === 'city_middle' && <span className="far">{t(', measured to the middle of the city')}</span>}</p>
      <div className="bill-body">
        <Lines items={now.items} people={people} busy={busy} onChange={(line, quantity) => void hand.change(line, quantity)} />
        <div className="total"><span>{t('Total, dishes only')}</span><Roll big>{rupees(now.total)}</Roll></div>
        <Checks receipt={receipt} checking={checking} />
        {!asksAgain && <NotKnown notes={receipt.not_known} />}
      </div>
      <div className="foot">
        {asksAgain ? (
          <>
            <p className="second" role="alert">{t('Nothing is ordered yet.')} {reason ? `${reason}${t.language === 'hi' ? '।' : '.'} ` : ''}{t('Order it anyway?')}</p>
            <div className="two">
              <Button disabled={placing} onClick={() => void hand.lookAgain()}>{t('Change it')}</Button>
              <LiveButton ready busy={placing} onClick={() => sayYes(bill)}>{t('Order anyway')}</LiveButton>
            </div>
          </>
        ) : (
          <LiveButton className="wide" ready={!checking} busy={placing} disabled={checking || (busy && !placing)} onClick={() => sayYes(bill)}>
            {checking ? t('Checking the new bill') : t('Yes, order for {total}', { total: rupees(receipt.total) })}
          </LiveButton>
        )}
      </div>
    </div>
  );
}
