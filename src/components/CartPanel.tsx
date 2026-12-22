'use client';

import type { Cart, Refusal } from '@/contract';

type CartPanelProps = {
  cart: Cart | null;
  loading: boolean;
  error?: Refusal | null;
  onRetry?: () => void;
  updatingDishId: string | null;
  previewing: boolean;
  quietPreview?: boolean;
  maxTotal: string;
  maxEta: string;
  onMaxTotalChange: (value: string) => void;
  onMaxEtaChange: (value: string) => void;
  onUpdateQty: (dishId: string, quantity: number) => void;
  onPreview: () => void;
  idPrefix?: string;
};

export function CartPanel({
  cart,
  loading,
  error = null,
  onRetry,
  updatingDishId,
  previewing,
  quietPreview = false,
  maxTotal,
  maxEta,
  onMaxTotalChange,
  onMaxEtaChange,
  onUpdateQty,
  onPreview,
  idPrefix = 'cart',
}: CartPanelProps) {
  if (loading && !cart) {
    return (
      <div className="ledger-card p-[var(--space-md)]">
        <h2 className="text-lg font-semibold text-[var(--color-ink)]">Your cart</h2>
        <p className="mt-[var(--space-sm)] text-sm text-[var(--color-ink-2)]">Loading cart…</p>
      </div>
    );
  }

  if (!cart && error) {
    return (
      <div className="ledger-card p-[var(--space-md)]">
        <h2 className="text-lg font-semibold text-[var(--color-ink)]">Your cart</h2>
        <div
          role="alert"
          className="mt-[var(--space-sm)] rounded-[var(--radius-sm)] border border-[var(--color-error)] bg-[var(--color-error-soft)] p-[var(--space-sm)] text-sm text-[var(--color-ink)]"
        >
          <p className="font-semibold text-[var(--color-error)]">Could not load cart</p>
          <p className="mt-[var(--space-2xs)]">{error.message}</p>
        </div>
        {onRetry && (
          <button type="button" onClick={onRetry} className="btn-quiet mt-[var(--space-sm)] w-full min-h-10 text-sm">
            Retry cart
          </button>
        )}
      </div>
    );
  }

  const items = cart?.items ?? [];
  const isEmpty = items.length === 0;

  return (
    <div className="ledger-card p-[var(--space-md)]">
      <div className="flex items-baseline justify-between gap-[var(--space-xs)]">
        <h2 className="text-lg font-semibold text-[var(--color-ink)]">Your cart</h2>
        {cart && (
          <span className="tabular text-sm text-[var(--color-ink-2)]">
            {cart.item_count} {cart.item_count === 1 ? 'item' : 'items'}
          </span>
        )}
      </div>

      {cart?.restaurant && (
        <p className="mt-[var(--space-2xs)] text-sm text-[var(--color-ink-2)]">
          From {cart.restaurant.name} ({cart.restaurant.city})
        </p>
      )}

      {isEmpty ? (
        <p className="mt-[var(--space-md)] text-sm text-[var(--color-ink-2)]">
          No dishes added yet. Search or open a menu to add dishes from one restaurant.
        </p>
      ) : (
        <>
          <ul className="mt-[var(--space-sm)] divide-y divide-[var(--color-rule)] list-none p-0 m-0">
            {items.map((item) => {
              const busy = updatingDishId === item.dish_id;
              return (
                <li key={item.dish_id} className="py-[var(--space-sm)] flex flex-col gap-[var(--space-xs)]">
                  <div className="flex items-baseline justify-between gap-[var(--space-sm)]">
                    <span className="min-w-0 text-sm font-semibold text-[var(--color-ink)]">{item.name}</span>
                    <span className="tabular shrink-0 text-sm font-semibold text-[var(--color-ink)]">
                      ₹{item.line_total}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-[var(--space-sm)]">
                    <span className="tabular text-xs text-[var(--color-muted)]">
                      ₹{item.unit_price} each
                    </span>
                    <div className="flex items-center gap-[var(--space-xs)]">
                      <button
                        type="button"
                        disabled={busy}
                        aria-label={`Decrease ${item.name} quantity`}
                        onClick={() => onUpdateQty(item.dish_id, item.quantity - 1)}
                        className="btn-quiet min-h-9 px-[var(--space-sm)] text-sm"
                      >
                        -
                      </button>
                      <span className="tabular text-sm font-semibold min-w-5 text-center">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        disabled={busy || item.quantity >= 20}
                        aria-label={`Increase ${item.name} quantity`}
                        onClick={() => onUpdateQty(item.dish_id, item.quantity + 1)}
                        className="btn-quiet min-h-9 px-[var(--space-sm)] text-sm"
                      >
                        +
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onUpdateQty(item.dish_id, 0)}
                        className="text-sm text-[var(--color-error)] underline underline-offset-2 px-[var(--space-2xs)] py-[var(--space-2xs)] cursor-pointer bg-transparent border-0"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>

          <div className="mt-[var(--space-sm)] grid grid-cols-2 gap-[var(--space-xs)] border-t border-[var(--color-rule)] pt-[var(--space-sm)]">
            <div>
              <label htmlFor={`${idPrefix}-max-total`} className="block text-xs text-[var(--color-ink-2)]">
                Max rupees
              </label>
              <input
                id={`${idPrefix}-max-total`}
                type="number"
                min={1}
                inputMode="numeric"
                value={maxTotal}
                disabled={previewing}
                onChange={(e) => onMaxTotalChange(e.target.value)}
                placeholder="Optional"
                className="field-input mt-[var(--space-2xs)] min-h-10 text-sm"
              />
            </div>
            <div>
              <label htmlFor={`${idPrefix}-max-eta`} className="block text-xs text-[var(--color-ink-2)]">
                Max minutes
              </label>
              <input
                id={`${idPrefix}-max-eta`}
                type="number"
                min={1}
                inputMode="numeric"
                value={maxEta}
                disabled={previewing}
                onChange={(e) => onMaxEtaChange(e.target.value)}
                placeholder="Optional"
                className="field-input mt-[var(--space-2xs)] min-h-10 text-sm"
              />
            </div>
          </div>

          <div className="mt-[var(--space-sm)] flex items-baseline justify-between border-t border-[var(--color-rule)] pt-[var(--space-sm)]">
            <span className="text-sm font-semibold text-[var(--color-ink)]">Items total</span>
            <span className="tabular text-lg font-semibold text-[var(--color-ink)]">
              ₹{cart?.total ?? 0}
            </span>
          </div>
          <p className="mt-[var(--space-2xs)] text-xs text-[var(--color-muted)]">
            No delivery fee or tax exists in the dataset.
          </p>

          <button
            type="button"
            disabled={previewing}
            aria-busy={previewing}
            onClick={onPreview}
            className={`${quietPreview ? 'btn-quiet' : 'btn-primary'} mt-[var(--space-md)] w-full`}
          >
            {previewing ? 'Checking receipt…' : 'Preview order'}
          </button>
        </>
      )}
    </div>
  );
}
