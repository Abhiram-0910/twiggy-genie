'use client';

import type { Refusal } from '@/contract';

type YesButtonProps = {
  total: number;
  submitting: boolean;
  onConfirm: () => void;
};

export function YesButton({ total, submitting, onConfirm }: YesButtonProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-[var(--space-xs)]">
      <button
        type="button"
        data-yes-button="true"
        disabled={submitting}
        aria-busy={submitting}
        onClick={onConfirm}
        className="btn-primary min-h-10 sm:min-h-[2.875rem] sm:order-2 scroll-mb-20 lg:scroll-mb-4"
      >
        {submitting ? 'Placing order…' : `Yes, place order (₹${total})`}
      </button>
      <p className="text-xs sm:text-sm text-[var(--color-ink-2)] sm:order-1">
        Locks this exact cart and places the order.
      </p>
    </div>
  );
}

type SecondQuestionPromptProps = {
  refusal: Refusal;
  total: number;
  submitting: boolean;
  onConfirmSecond: (confirmationId: string) => void;
  onCancel: () => void;
};

export function SecondQuestionPrompt({
  refusal,
  total,
  submitting,
  onConfirmSecond,
  onCancel,
}: SecondQuestionPromptProps) {
  if (!refusal.confirmation_id) return null;

  const expiry = refusal.expires_at
    ? new Date(refusal.expires_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
    : null;

  return (
    <section
      role="alertdialog"
      aria-labelledby="second-question-title"
      className="rounded-[var(--radius-card)] border-2 border-[var(--color-warn)] bg-[var(--color-warn-soft)] p-[var(--space-md)]"
    >
      <h3 id="second-question-title" className="text-lg font-semibold text-[var(--color-ink)]">
        Confirm once more before ordering ₹{total}
      </h3>
      <p className="mt-[var(--space-xs)] text-base text-[var(--color-ink)]">{refusal.message}</p>
      {expiry && (
        <p className="mt-[var(--space-2xs)] tabular text-sm text-[var(--color-ink-2)]">
          Second confirmation valid until {expiry}.
        </p>
      )}
      <div className="mt-[var(--space-md)] flex flex-wrap gap-[var(--space-sm)]">
        <button
          type="button"
          disabled={submitting}
          aria-busy={submitting}
          onClick={() => onConfirmSecond(refusal.confirmation_id!)}
          className="btn-primary"
        >
          {submitting ? 'Placing order…' : `Yes, confirm ₹${total} order`}
        </button>
        <button type="button" disabled={submitting} onClick={onCancel} className="btn-quiet">
          Hold on, let me edit cart
        </button>
      </div>
    </section>
  );
}
