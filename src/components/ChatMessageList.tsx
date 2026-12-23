'use client';

import { useEffect } from 'react';
import type {
  ChatError,
  ChatQuestion,
  ChatReceipt,
  ChatStep,
  GenieMessage,
  Menu,
  Order,
  PersonBill,
  SearchResult,
} from '@/contract';
import { ChatResults } from './ChatResults';
import { YesButton } from './ConfirmActions';
import { OrderTracker } from './OrderTracker';
import { ProofReceipt } from './ProofReceipt';
import { RuleCountRow } from './RuleCountRow';

type ChatMessageListProps = {
  messages: GenieMessage[];
  isBusy: boolean;
  yesBusyReceiptId: string | null;
  nowMs: number;
  activeMenu: Menu | null;
  menuLoadingId: string | null;
  addingDishId: string | null;
  liveOrders: Record<string, Order>;
  orderBills?: Record<string, PersonBill[]>;
  cancellingOrderId: string | null;
  hasSpeechOutput?: boolean;
  speakingId?: string | null;
  onToggleSpeak?: (id: string, text: string) => void;
  onSendOption: (text: string) => void;
  onConfirmReceipt: (receiptId: string) => void;
  onRetry: () => void;
  onOpenManual: () => void;
  onAddDish: (dishId: string) => void;
  onOpenMenu: (restaurantId: string) => void;
  onCloseMenu: () => void;
  onCancelOrder: (orderId: string) => void;
};

function StepRow({ step }: { step: ChatStep }) {
  return (
    <li className="flex flex-wrap items-baseline justify-between gap-x-[var(--space-md)] gap-y-[var(--space-2xs)] border-b border-[var(--color-rule)] pb-[var(--space-xs)] last:border-b-0 last:pb-0">
      <div className="min-w-0 flex-1">
        <span className="text-sm font-semibold text-[var(--color-ink)]">{step.says}</span>
        {step.added.length > 0 && (
          <span className="mt-[var(--space-3xs)] block text-xs text-[var(--color-ink-2)]">
            Added from your words: {step.added.join(', ')}
          </span>
        )}
      </div>
      <span
        className={`mono-id text-xs font-semibold ${
          step.state === 'done'
            ? 'text-[var(--color-ok)]'
            : step.state === 'refused'
              ? 'text-[var(--color-error)]'
              : 'text-[var(--color-muted)]'
        }`}
      >
        {step.state === 'running' ? 'Running' : step.state === 'done' ? 'Done' : step.refusal_code ?? 'Refused'}
      </span>
    </li>
  );
}

function QuestionCard({
  question,
  disabled,
  onSelect,
}: {
  question: ChatQuestion;
  disabled: boolean;
  onSelect: (text: string) => void;
}) {
  return (
    <section
      aria-label={question.kind === 'second_yes' ? 'Second confirmation question' : 'Clarifying question'}
      className={`rounded-[var(--radius-card)] border p-[var(--space-sm)] sm:p-[var(--space-md)] ${
        question.kind === 'second_yes'
          ? 'border-[var(--color-warn)] bg-[var(--color-warn-soft)]'
          : 'border-[var(--color-rule)] bg-[var(--color-paper-2)]'
      }`}
    >
      <p className="text-sm sm:text-base font-semibold text-[var(--color-ink)]">{question.question}</p>
      {question.options.length > 0 && (
        <div className="mt-[var(--space-xs)] flex flex-wrap gap-[var(--space-xs)]">
          {question.options.map((option) => (
            <button
              key={option}
              type="button"
              disabled={disabled}
              onClick={() => onSelect(option)}
              className="btn-quiet min-h-10 px-[var(--space-sm)] text-sm"
            >
              {option}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

function StreamErrorCard({
  err,
  isBusy,
  isLatest,
  newestReceiptId,
  onRetry,
  onOpenManual,
}: {
  err: ChatError;
  isBusy: boolean;
  isLatest: boolean;
  newestReceiptId: string | null;
  onRetry: () => void;
  onOpenManual: () => void;
}) {
  return (
    <div
      role="alert"
      className="rounded-[var(--radius-card)] border border-[var(--color-error)] bg-[var(--color-error-soft)] p-[var(--space-md)] text-[var(--color-ink)]"
    >
      <p className="text-sm font-semibold text-[var(--color-error)]">{err.code}</p>
      <p className="mt-[var(--space-2xs)] text-base">{err.message}</p>
      <div className="mt-[var(--space-sm)] flex flex-wrap gap-[var(--space-sm)]">
        {/* A retry sends the newest message again, so an older card must not offer it. */}
        {err.can_retry && isLatest && (
          <button type="button" disabled={isBusy} onClick={onRetry} className="btn-quiet min-h-10 px-[var(--space-md)] text-sm">
            Try again
          </button>
        )}
        {err.code === 'RECEIPT_OUTDATED' && newestReceiptId && (
          <a href={`#receipt-${newestReceiptId}`} className="btn-quiet min-h-10 px-[var(--space-md)] text-sm">
            Jump to newest receipt
          </a>
        )}
        {(err.code === 'MODEL_UNAVAILABLE' || err.code === 'DAILY_LIMIT') && (
          <button type="button" onClick={onOpenManual} className="btn-quiet min-h-10 px-[var(--space-md)] text-sm">
            Use manual search and cart
          </button>
        )}
      </div>
    </div>
  );
}

export function ChatMessageList({
  messages,
  isBusy,
  yesBusyReceiptId,
  nowMs,
  activeMenu,
  menuLoadingId,
  addingDishId,
  liveOrders,
  orderBills = {},
  cancellingOrderId,
  hasSpeechOutput = false,
  speakingId = null,
  onToggleSpeak,
  onSendOption,
  onConfirmReceipt,
  onRetry,
  onOpenManual,
  onAddDish,
  onOpenMenu,
  onCloseMenu,
  onCancelOrder,
}: ChatMessageListProps) {
  let newestMsgIdx = -1;
  let newestPartIdx = -1;
  let newestReceiptId: string | null = null;
  for (let m = messages.length - 1; m >= 0 && newestMsgIdx === -1; m -= 1) {
    const parts = messages[m]!.parts;
    for (let p = parts.length - 1; p >= 0; p -= 1) {
      const part = parts[p]!;
      if (part.type === 'data-receipt') {
        newestMsgIdx = m;
        newestPartIdx = p;
        newestReceiptId = part.data.receipt_id;
        break;
      }
    }
  }

  // Again when the bill comes and when the answer ends: at the moment of sending the page is still too short to scroll that far.
  const newestUserId = messages.findLast(({ role }) => role === 'user')?.id;
  useEffect(() => {
    if (newestUserId && messages.length > 2) {
      document.getElementById(`msg-${newestUserId}`)?.scrollIntoView({ block: 'start' });
    }
    if (newestReceiptId) document.querySelector('[data-yes-button="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [newestUserId, messages.length, newestReceiptId, isBusy]);

  return (
    <div className="flex flex-col gap-[var(--space-sm)]" aria-live="polite">
      {messages.map((msg, msgIdx) => {
        if (msg.role === 'user') {
          const text = msg.parts.filter((p) => p.type === 'text').map((p) => p.text).join('');
          return (
            <div key={msg.id} id={`msg-${msg.id}`} className="ledger-well scroll-mt-[var(--space-sm)] px-[var(--space-sm)] py-[var(--space-2xs)] sm:py-[var(--space-xs)]">
              <p className="text-xs sm:text-sm text-[var(--color-ink)] whitespace-pre-wrap leading-snug">
                <span className="font-semibold text-[var(--color-muted)] mr-[var(--space-xs)]">You:</span>
                {text}
              </p>
            </div>
          );
        }

        const isLatestMsg = msgIdx === messages.length - 1;
        const hasOutdated = msg.parts.some(
          (p) => p.type === 'data-error' && (p.data as ChatError).code === 'RECEIPT_OUTDATED',
        );
        const textContent = msg.parts
          .filter((p) => p.type === 'text')
          .map((p) => p.text.trim())
          .filter(Boolean)
          .join('\n');
        const stepParts = msg.parts.filter((p) => p.type === 'data-step');
        const searchParts = msg.parts.filter((p) => p.type === 'data-search');
        const questionParts = msg.parts.filter((p) => p.type === 'data-question');
        const receiptEntries = msg.parts.flatMap((part, partIdx) =>
          part.type === 'data-receipt' ? [{ part, partIdx }] : [],
        );
        const orderParts = msg.parts.filter((p) => p.type === 'data-order');
        const errorParts = msg.parts.filter((p) => p.type === 'data-error');

        const activeStep = isBusy && isLatestMsg
          ? ((stepParts.findLast((s) => (s.data as ChatStep).state === 'running')?.data
              ?? stepParts.at(-1)?.data) as ChatStep | undefined)
          : undefined;

        const newestReceiptInMsg = receiptEntries.at(-1)?.part.data as ChatReceipt | undefined;
        const receiptDishIds = newestReceiptInMsg
          ? newestReceiptInMsg.receipt.items.map((item) => item.dish_id)
          : [];
        const receiptDishSet = new Set(receiptDishIds);

        return (
          <article key={msg.id} className="ledger-card p-[var(--space-xs)] sm:p-[var(--space-sm)] flex flex-col gap-[var(--space-2xs)] sm:gap-[var(--space-xs)]">
            <div className="flex items-baseline justify-between gap-[var(--space-xs)]">
              <p className="text-xs font-semibold text-[var(--color-accent)]">Genie</p>
              <div className="flex items-center gap-[var(--space-xs)]">
                {textContent && hasSpeechOutput && onToggleSpeak && (
                  <button
                    type="button"
                    onClick={() => onToggleSpeak(msg.id, textContent)}
                    className="btn-quiet min-h-7 px-[var(--space-xs)] text-xs"
                  >
                    {speakingId === msg.id ? 'Stop reading' : 'Read aloud'}
                  </button>
                )}
                {isBusy && isLatestMsg && !activeStep && (
                  <span role="status" className="text-xs font-semibold text-[var(--color-muted)]">
                    Checking the menu…
                  </span>
                )}
              </div>
            </div>

            {isBusy && isLatestMsg && activeStep && (
              <div role="status" className="ledger-well px-[var(--space-sm)] py-[var(--space-xs)] flex flex-wrap items-baseline justify-between gap-[var(--space-xs)]">
                <span className="text-sm font-semibold text-[var(--color-ink)]">{activeStep.says}</span>
                <span className="mono-id text-xs font-semibold text-[var(--color-muted)]">
                  {activeStep.state === 'running' ? 'Running' : activeStep.state === 'done' ? 'Done' : activeStep.refusal_code ?? 'Refused'}
                </span>
              </div>
            )}

            {textContent && (
              <p className="text-sm sm:text-base text-[var(--color-ink)] whitespace-pre-wrap" data-testid="genie-sentence">
                {textContent}
              </p>
            )}

            {questionParts.map((part, idx) => (
              <QuestionCard
                key={part.id ?? `q-${idx}`}
                question={part.data as ChatQuestion}
                disabled={!isLatestMsg || isBusy}
                onSelect={onSendOption}
              />
            ))}

            {receiptEntries.map(({ part, partIdx }, idx) => {
              const cr = part.data as ChatReceipt;
              const isNewest = msgIdx === newestMsgIdx && partIdx === newestPartIdx;
              const hasOrderAfter = msg.parts.slice(partIdx + 1).some((p) => p.type === 'data-order');
              const expired = new Date(cr.expires_at).getTime() <= nowMs;
              const showYes = isNewest && isLatestMsg && !hasOrderAfter && !hasOutdated;
              return (
                <div key={part.id ?? `rcpt-${idx}`} id={`receipt-${cr.receipt_id}`} className="flex flex-col gap-[var(--space-xs)]">
                  <ProofReceipt chatReceipt={cr} />
                  {showYes && (
                    expired ? (
                      <p className="text-sm font-semibold text-[var(--color-warn)]">
                        This receipt has expired. Ask Genie for a fresh preview.
                      </p>
                    ) : (
                      <YesButton
                        total={cr.receipt.total}
                        submitting={isBusy || yesBusyReceiptId === cr.receipt_id}
                        onConfirm={() => onConfirmReceipt(cr.receipt_id)}
                      />
                    )
                  )}
                </div>
              );
            })}

            {orderParts.map((part, idx) => {
              const rawOrder = part.data as Order;
              const order = liveOrders[rawOrder.order_id] ?? rawOrder;
              return (
                <OrderTracker
                  key={part.id ?? `ord-${idx}`}
                  order={order}
                  people={orderBills[order.order_id]}
                  cancelling={cancellingOrderId === order.order_id}
                  onCancel={onCancelOrder}
                />
              );
            })}

            {errorParts.map((part, idx) => (
              <StreamErrorCard
                key={part.id ?? `err-${idx}`}
                err={part.data as ChatError}
                isBusy={isBusy}
                isLatest={isLatestMsg}
                newestReceiptId={newestReceiptId}
                onRetry={onRetry}
                onOpenManual={onOpenManual}
              />
            ))}

            {searchParts.map((part, idx) => {
              const search = part.data as SearchResult;
              if (search.restaurants.length > 0) return null;
              return (
                <ChatResults
                  key={part.id ?? `miss-${idx}`}
                  result={search}
                  hideCounts
                  activeMenu={activeMenu}
                  menuLoadingId={menuLoadingId}
                  addingDishId={addingDishId}
                  onAddDish={onAddDish}
                  onOpenMenu={onOpenMenu}
                  onCloseMenu={onCloseMenu}
                />
              );
            })}

            {(searchParts.length > 0 || (stepParts.length > 0 && !(isBusy && isLatestMsg))) && (
              <div className="flex flex-col gap-[var(--space-xs)] border-t border-[var(--color-rule)] pt-[var(--space-xs)]">
                {searchParts.map((part, idx) => {
                  const search = part.data as SearchResult;
                  const totalChecked = search.counts[0]?.dishes_left ?? search.fitting_dishes;
                  return search.counts.length > 0 ? (
                    <details key={part.id ?? `counts-${idx}`} className="rounded-[var(--radius-sm)] bg-[var(--color-paper-2)] px-[var(--space-sm)] py-[var(--space-xs)]">
                      <summary className="cursor-pointer select-none text-xs sm:text-sm font-semibold text-[var(--color-ink)]">
                        {totalChecked} dishes checked, {search.fitting_dishes} fit
                      </summary>
                      <div className="mt-[var(--space-xs)]">
                        <RuleCountRow counts={search.counts} removedLastDishes={search.removed_last_dishes} />
                      </div>
                    </details>
                  ) : null;
                })}

                {stepParts.length > 0 && !(isBusy && isLatestMsg) && (
                  <details className="rounded-[var(--radius-sm)] bg-[var(--color-paper-2)] px-[var(--space-sm)] py-[var(--space-xs)]">
                    <summary className="cursor-pointer select-none text-xs sm:text-sm font-semibold text-[var(--color-ink)] truncate">
                      {stepParts.length} tool {stepParts.length === 1 ? 'step' : 'steps'}:{' '}
                      {stepParts.map((s) => (s.data as ChatStep).says).join(', ')}
                    </summary>
                    <ol className="mt-[var(--space-xs)] flex flex-col gap-[var(--space-xs)] list-none p-0 m-0 border-t border-[var(--color-rule)] pt-[var(--space-xs)]">
                      {stepParts.map((s, idx) => (
                        <StepRow key={s.id ?? idx} step={s.data as ChatStep} />
                      ))}
                    </ol>
                  </details>
                )}

                {searchParts.map((part, idx) => {
                  const search = part.data as SearchResult;
                  if (search.fitting_dishes === 0) return null;
                  const matchedOnReceipt = search.restaurants
                    .flatMap((r) => r.dishes)
                    .filter((d) => receiptDishSet.has(d.dish_id)).length;
                  const otherCount = Math.max(0, search.fitting_dishes - matchedOnReceipt);
                  if (otherCount === 0) return null;
                  const summaryLabel = matchedOnReceipt > 0
                    ? `${otherCount} other ${otherCount === 1 ? 'dish' : 'dishes'} that fit`
                    : `${search.fitting_dishes} ${search.fitting_dishes === 1 ? 'dish fits' : 'dishes fit'}`;
                  return (
                    <details
                      key={part.id ?? `other-${idx}`}
                      open={receiptEntries.length === 0 && questionParts.length === 0 && orderParts.length === 0}
                      className="rounded-[var(--radius-sm)] bg-[var(--color-paper-2)] px-[var(--space-sm)] py-[var(--space-xs)]"
                    >
                      <summary className="cursor-pointer select-none text-xs sm:text-sm font-semibold text-[var(--color-ink)]">
                        {summaryLabel}
                      </summary>
                      <div className="mt-[var(--space-xs)]">
                        <ChatResults
                          result={search}
                          hideCounts
                          excludeDishIds={receiptDishIds}
                          activeMenu={activeMenu}
                          menuLoadingId={menuLoadingId}
                          addingDishId={addingDishId}
                          onAddDish={onAddDish}
                          onOpenMenu={onOpenMenu}
                          onCloseMenu={onCloseMenu}
                        />
                      </div>
                    </details>
                  );
                })}
              </div>
            )}

            {msg.metadata && (
              <p className="tabular border-t border-[var(--color-rule)] pt-[var(--space-xs)] text-xs text-[var(--color-muted)]">
                {[
                  msg.metadata.model,
                  `${msg.metadata.ms} ms`,
                  `${msg.metadata.input_tokens + msg.metadata.output_tokens} tokens`,
                  msg.metadata.rupees !== null ? `₹${msg.metadata.rupees.toFixed(2)}` : null,
                ].filter(Boolean).join(', ')}
              </p>
            )}
          </article>
        );
      })}
    </div>
  );
}
