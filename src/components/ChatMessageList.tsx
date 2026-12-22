'use client';

import { useEffect } from 'react';
import type {
  Cart,
  ChatError,
  ChatQuestion,
  ChatReceipt,
  ChatStep,
  GenieMessage,
  Menu,
  Order,
  SearchResult,
} from '@/contract';
import { ChatResults } from './ChatResults';
import { YesButton } from './ConfirmActions';
import { OrderTracker } from './OrderTracker';
import { ProofReceipt } from './ProofReceipt';

type ChatMessageListProps = {
  messages: GenieMessage[];
  isBusy: boolean;
  yesBusyReceiptId: string | null;
  nowMs: number;
  activeMenu: Menu | null;
  menuLoadingId: string | null;
  addingDishId: string | null;
  liveOrders: Record<string, Order>;
  cancellingOrderId: string | null;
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
      className={`rounded-[var(--radius-card)] border p-[var(--space-md)] ${
        question.kind === 'second_yes'
          ? 'border-[var(--color-warn)] bg-[var(--color-warn-soft)]'
          : 'border-[var(--color-rule)] bg-[var(--color-paper-2)]'
      }`}
    >
      <p className="text-base font-semibold text-[var(--color-ink)]">{question.question}</p>
      {question.options.length > 0 && (
        <div className="mt-[var(--space-sm)] flex flex-wrap gap-[var(--space-xs)]">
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
  cancellingOrderId,
  onSendOption,
  onConfirmReceipt,
  onRetry,
  onOpenManual,
  onAddDish,
  onOpenMenu,
  onCloseMenu,
  onCancelOrder,
}: ChatMessageListProps) {
  const newestUserId = messages.findLast(({ role }) => role === 'user')?.id;
  useEffect(() => {
    if (newestUserId) document.getElementById(`msg-${newestUserId}`)?.scrollIntoView({ block: 'start' });
  }, [newestUserId]);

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

  return (
    <div className="flex flex-col gap-[var(--space-md)]" aria-live="polite">
      {messages.map((msg, msgIdx) => {
        if (msg.role === 'user') {
          const text = msg.parts.filter((p) => p.type === 'text').map((p) => p.text).join('');
          return (
            <div key={msg.id} id={`msg-${msg.id}`} className="ledger-well scroll-mt-[var(--space-sm)] p-[var(--space-md)]">
              <p className="text-xs font-semibold text-[var(--color-muted)]">You</p>
              <p className="mt-[var(--space-2xs)] text-base text-[var(--color-ink)] whitespace-pre-wrap">{text}</p>
            </div>
          );
        }

        const isLatestMsg = msgIdx === messages.length - 1;
        const hasOutdated = msg.parts.some(
          (p) => p.type === 'data-error' && (p.data as ChatError).code === 'RECEIPT_OUTDATED',
        );
        const stepParts = msg.parts.filter((p) => p.type === 'data-step');
        let renderedSteps = false;

        return (
          <article key={msg.id} className="ledger-card p-[var(--space-md)] flex flex-col gap-[var(--space-md)]">
            <p className="text-xs font-semibold text-[var(--color-accent)]">Genie</p>
            {msg.parts.map((part, partIdx) => {
              if (part.type === 'text') {
                if (!part.text.trim()) return null;
                return (
                  <p key={`txt-${partIdx}`} className="text-base text-[var(--color-ink)] whitespace-pre-wrap">
                    {part.text}
                  </p>
                );
              }
              if (part.type === 'data-step') {
                if (renderedSteps) return null;
                renderedSteps = true;
                return (
                  <section key="steps" aria-label="Tool calls" className="ledger-well p-[var(--space-sm)]">
                    <h3 className="font-sans text-sm font-semibold text-[var(--color-ink)]">Tool steps</h3>
                    <ol className="mt-[var(--space-xs)] flex flex-col gap-[var(--space-xs)] list-none p-0 m-0">
                      {stepParts.map((s, idx) => (
                        <StepRow key={s.id ?? idx} step={s.data as ChatStep} />
                      ))}
                    </ol>
                  </section>
                );
              }
              if (part.type === 'data-search') {
                return (
                  <ChatResults
                    key={part.id ?? `search-${partIdx}`}
                    result={part.data as SearchResult}
                    activeMenu={activeMenu}
                    menuLoadingId={menuLoadingId}
                    addingDishId={addingDishId}
                    onAddDish={onAddDish}
                    onOpenMenu={onOpenMenu}
                    onCloseMenu={onCloseMenu}
                  />
                );
              }
              if (part.type === 'data-cart') {
                const c = part.data as Cart;
                return (
                  <p key={part.id ?? `cart-${partIdx}`} className="text-xs text-[var(--color-ink-2)]">
                    {c.item_count > 0
                      ? `Cart updated: ${c.item_count} ${c.item_count === 1 ? 'item' : 'items'} (₹${c.total})`
                      : 'Cart is now empty'}
                  </p>
                );
              }
              if (part.type === 'data-question') {
                return (
                  <QuestionCard
                    key={part.id ?? `q-${partIdx}`}
                    question={part.data as ChatQuestion}
                    disabled={!isLatestMsg || isBusy}
                    onSelect={onSendOption}
                  />
                );
              }
              if (part.type === 'data-receipt') {
                const cr = part.data as ChatReceipt;
                const isNewest = msgIdx === newestMsgIdx && partIdx === newestPartIdx;
                const hasOrderAfter = msg.parts.slice(partIdx + 1).some((p) => p.type === 'data-order');
                const expired = new Date(cr.expires_at).getTime() <= nowMs;
                const showYes = isNewest && isLatestMsg && !hasOrderAfter && !hasOutdated;
                return (
                  <div key={part.id ?? `rcpt-${partIdx}`} id={`receipt-${cr.receipt_id}`} className="flex flex-col gap-[var(--space-sm)]">
                    <ProofReceipt chatReceipt={cr} />
                    {showYes && (
                      expired ? (
                        <p className="text-sm font-semibold text-[var(--color-warn)]">
                          This receipt has expired. Ask Genie for a fresh preview.
                        </p>
                      ) : (
                        <div className="hidden lg:block">
                          <YesButton
                            total={cr.receipt.total}
                            submitting={isBusy || yesBusyReceiptId === cr.receipt_id}
                            onConfirm={() => onConfirmReceipt(cr.receipt_id)}
                          />
                        </div>
                      )
                    )}
                  </div>
                );
              }
              if (part.type === 'data-order') {
                const rawOrder = part.data as Order;
                const order = liveOrders[rawOrder.order_id] ?? rawOrder;
                return (
                  <OrderTracker
                    key={part.id ?? `ord-${partIdx}`}
                    order={order}
                    cancelling={cancellingOrderId === order.order_id}
                    onCancel={onCancelOrder}
                  />
                );
              }
              if (part.type === 'data-error') {
                return (
                  <StreamErrorCard
                    key={part.id ?? `err-${partIdx}`}
                    err={part.data as ChatError}
                    isBusy={isBusy}
                    isLatest={isLatestMsg}
                    newestReceiptId={newestReceiptId}
                    onRetry={onRetry}
                    onOpenManual={onOpenManual}
                  />
                );
              }
              return null;
            })}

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
