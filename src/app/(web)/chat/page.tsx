'use client';

import Link from 'next/link';
import type { Order } from '@/contract';
import { Composer } from '@/components/Composer';
import { useOrderStream } from '@/components/lib/order-stream';
import { useGenieDesk } from '@/components/lib/use-genie-desk';
import { ManualDesk } from '@/components/ManualDesk';
import { RefusalBanner } from '@/components/RefusalBanner';
import { SuggestionsBar } from '@/components/SuggestionsBar';
import { Till } from '@/components/Till';
import { TurnFolds } from '@/components/TurnFolds';
import { Turns } from '@/components/Turns';

/** One status stream for each order, so a second order does not freeze the first. */
function LiveOrder({ order, onUpdate }: { order: Order; onUpdate: (next: Order) => void }) {
  useOrderStream(order, onUpdate);
  return null;
}

export default function ChatPage() {
  const genie = useGenieDesk();
  const { desk, orders, rules, chat, voice, turns, bill, onBill, addDish, manual } = genie;
  const { isBusy } = chat;
  const fresh = turns.length === 0;
  const newest = isBusy ? null : turns.at(-1)?.answer;
  const readAloud = voice.mounted && voice.hasOutput ? { speakingId: voice.speakingId, toggle: voice.toggleSpeaking } : null;
  return (
    <div className="wrap">
      {desk.refusal && (
        // It can come from a button far down the page, so it stays in view.
        <div className="sticky top-2 z-20">
          <RefusalBanner
            refusal={desk.refusal} replacing={desk.replacingCart} onClose={desk.dismissRefusal}
            onReplaceCart={desk.pendingDishId ? () => addDish(desk.pendingDishId!, true) : undefined}
          />
        </div>
      )}
      <div className={`desk ${fresh ? 'fresh' : ''}`}>
        <div className="talk">
          <h1 className={fresh ? 'fresh-title' : 'sr-only'}>{fresh ? 'What are you hungry for?' : 'Your order'}</h1>
          <Turns
            turns={turns} busy={isBusy} desk={desk} onBill={onBill} onAddDish={addDish} onAnswer={genie.send}
            readAloud={readAloud} onRetry={() => void chat.retryLast()} onManual={() => manual.setOpen(true)}
          />
          {chat.parsedHttpError && <RefusalBanner refusal={chat.parsedHttpError} />}
          {chat.error && !chat.parsedHttpError && (
            <div role="alert" className="notice">
              <b>Connection interrupted</b>
              <p>The answer stopped before it was finished. Your cart and your orders were loaded again from the server.</p>
              {chat.canRetryHttp && (
                <div><button type="button" disabled={isBusy} onClick={() => void genie.retryAfterDrop()} className="btn-quiet">Try again</button></div>
              )}
            </div>
          )}
          {genie.dropNote && <p role="status" className="notice">{genie.dropNote}</p>}
          {orders.cancelRefusal && <RefusalBanner refusal={orders.cancelRefusal} />}
          {Object.values(orders.orders).map((order) => <LiveOrder key={order.order_id} order={order} onUpdate={orders.hearOrder} />)}
        </div>

        <Till
          desk={desk} orders={orders} bill={bill} gone={genie.gone} busy={isBusy} asking={Boolean(turns.at(-1)?.answer?.questions.length)} firstAnswer={isBusy && turns.length === 1}
          placing={desk.placing || chat.yesBusyReceiptId !== null} printMs={turns.length > 1 || bill?.from === 'hand' ? 700 : 1700}
          onYes={genie.sayYes} onSecondYes={(id) => void genie.confirmByHand(id, bill?.receipt ?? null)}
          onQty={genie.changeQty}
        />

        <div className="reply">
          {newest && <TurnFolds answer={newest} desk={desk} onBill={onBill} onAddDish={addDish} readAloud={readAloud} latest />}
          <Composer {...genie.composer} fresh={fresh} busy={isBusy} placing={chat.yesBusyReceiptId !== null} voice={voice}>
            <SuggestionsBar desk={desk} onAddDish={addDish} />
          </Composer>
          <div className="reply-tools">
            {rules.headline && <span data-testid="order-rules-headline">Rules for this order: {rules.headline}</span>}
            <Link href="/profile" className="link-btn">Edit profile rules</Link>
            <button type="button" aria-expanded={manual.open} onClick={() => manual.setOpen((open) => !open)} className="link-btn">
              {manual.open ? 'Hide manual search' : 'Manual search'}
            </button>
          </div>
          {manual.open && (
            <ManualDesk
              desk={desk} onAddDish={addDish}
              onSearch={() => {
                rules.setServerRules(null); // the rules of this search count from here on, not those of the last chat answer
                void desk.submitSearch();
              }}
            />
          )}
        </div>
      </div>
    </div>
  );
}
