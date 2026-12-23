'use client';

import { useState } from 'react';
import type { Cart, FriendRules, HostGroup, Refusal } from '@/contract';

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
  hostGroup?: HostGroup | null;
  groupLinkToken?: string | null;
  groupBusy?: boolean;
  onStartGroup?: () => void;
  onEndGroup?: () => void;
  onRemoveFriend?: (friendNumber: number) => void;
  idPrefix?: string;
};

function rulesSummary(rules: FriendRules): string {
  const parts: string[] = [rules.diet];
  if (rules.allergens.length > 0) parts.push(`no ${rules.allergens.map((a) => a.replace('_', ' ')).join(', ')}`);
  if (rules.unlabelled_allergies.length > 0) {
    parts.push(`not labelled: ${rules.unlabelled_allergies.join(', ')}`);
  }
  return parts.join(', ');
}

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
  hostGroup = null,
  groupLinkToken = null,
  groupBusy = false,
  onStartGroup,
  onEndGroup,
  onRemoveFriend,
  idPrefix = 'cart',
}: CartPanelProps) {
  const [copied, setCopied] = useState(false);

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
  const isEmpty = !hostGroup && items.length === 0;
  const shareUrl = groupLinkToken && typeof window !== 'undefined'
    ? `${window.location.origin}/group#${groupLinkToken}`
    : null;
  const groupExpiry = hostGroup
    ? new Date(hostGroup.expires_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
    : null;
  const displayTotal = hostGroup ? hostGroup.total : (cart?.total ?? 0);

  async function copyShareUrl() {
    if (!shareUrl || typeof navigator === 'undefined' || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard permission errors; the input stays selectable.
    }
  }

  return (
    <div className="ledger-card p-[var(--space-md)]">
      <div className="flex items-baseline justify-between gap-[var(--space-xs)]">
        <h2 className="text-lg font-semibold text-[var(--color-ink)]">
          {hostGroup ? 'Group cart' : 'Your cart'}
        </h2>
        {hostGroup ? (
          <span className="tabular text-sm text-[var(--color-ink-2)]">
            {hostGroup.people.length} {hostGroup.people.length === 1 ? 'person' : 'people'}
          </span>
        ) : cart ? (
          <span className="tabular text-sm text-[var(--color-ink-2)]">
            {cart.item_count} {cart.item_count === 1 ? 'item' : 'items'}
          </span>
        ) : null}
      </div>

      {(hostGroup?.restaurant ?? cart?.restaurant) && (
        <p className="mt-[var(--space-2xs)] text-sm text-[var(--color-ink-2)]">
          From {(hostGroup?.restaurant ?? cart!.restaurant)!.name} ({(hostGroup?.restaurant ?? cart!.restaurant)!.city})
        </p>
      )}

      {hostGroup && (
        <div className="mt-[var(--space-sm)] rounded-[var(--radius-sm)] border border-[var(--color-rule)] bg-[var(--color-paper-2)] p-[var(--space-sm)] flex flex-col gap-[var(--space-xs)]">
          <div className="flex flex-wrap items-baseline justify-between gap-[var(--space-xs)]">
            <span className="text-xs font-semibold text-[var(--color-ink)]">Group link open</span>
            <span className="tabular text-xs text-[var(--color-muted)]">Expires {groupExpiry}</span>
          </div>
          {shareUrl ? (
            <div className="flex flex-col gap-[var(--space-2xs)]">
              <label htmlFor={`${idPrefix}-group-link`} className="text-xs text-[var(--color-ink-2)]">
                Share this link with friends (never leaves the hash)
              </label>
              <div className="flex gap-[var(--space-2xs)]">
                <input
                  id={`${idPrefix}-group-link`}
                  type="text"
                  readOnly
                  value={shareUrl}
                  onFocus={(e) => e.currentTarget.select()}
                  className="field-input min-h-9 px-[var(--space-xs)] text-xs mono-id"
                />
                <button
                  type="button"
                  onClick={() => void copyShareUrl()}
                  className="btn-quiet min-h-9 px-[var(--space-xs)] text-xs shrink-0"
                >
                  {copied ? 'Copied' : 'Copy'}
                </button>
              </div>
            </div>
          ) : (
            <p className="text-xs text-[var(--color-ink-2)]">
              Link token was shown when created. Mint a new link below if needed; friends stay in the group.
            </p>
          )}
          <div className="flex flex-wrap gap-[var(--space-xs)]">
            {onStartGroup && (
              <button
                type="button"
                disabled={groupBusy}
                onClick={onStartGroup}
                className="btn-quiet min-h-9 px-[var(--space-sm)] text-xs"
              >
                New link
              </button>
            )}
            {onEndGroup && (
              <button
                type="button"
                disabled={groupBusy}
                onClick={onEndGroup}
                className="btn-danger min-h-9 px-[var(--space-sm)] text-xs"
              >
                End group
              </button>
            )}
          </div>
        </div>
      )}

      {isEmpty ? (
        <p className="mt-[var(--space-md)] text-sm text-[var(--color-ink-2)]">
          No dishes added yet. Search or open a menu to add dishes from one restaurant.
        </p>
      ) : (
        <>
          {hostGroup ? (
            <div className="mt-[var(--space-sm)] flex flex-col gap-[var(--space-sm)]">
              {hostGroup.people.map((person) => {
                const isHost = person.number === 0;
                return (
                  <div key={person.number} className="border-t border-[var(--color-rule)] pt-[var(--space-sm)]">
                    <div className="flex flex-wrap items-baseline justify-between gap-[var(--space-xs)]">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-[var(--color-ink)] break-words">
                          {isHost ? 'You (Host)' : (person.name ?? person.label)}
                        </p>
                        {person.rules && (
                          <p className="text-xs text-[var(--color-ink-2)] break-words">
                            Rules: {rulesSummary(person.rules)}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-[var(--space-xs)]">
                        <span className="tabular text-sm font-semibold text-[var(--color-ink)]">₹{person.total}</span>
                        {!isHost && onRemoveFriend && (
                          <button
                            type="button"
                            disabled={groupBusy}
                            onClick={() => onRemoveFriend(person.number)}
                            className="text-xs text-[var(--color-error)] underline underline-offset-2 cursor-pointer bg-transparent border-0 p-0"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    </div>

                    {person.lines.length === 0 ? (
                      <p className="mt-[var(--space-2xs)] text-xs text-[var(--color-muted)]">No dishes added yet.</p>
                    ) : (
                      <ul className="mt-[var(--space-xs)] divide-y divide-[var(--color-rule)] list-none p-0 m-0">
                        {person.lines.map((item, idx) => {
                          const busy = updatingDishId === item.dish_id;
                          return (
                            <li key={`${item.dish_id}-${idx}`} className="py-[var(--space-xs)] flex flex-col gap-[var(--space-2xs)]">
                              <div className="flex items-baseline justify-between gap-[var(--space-sm)]">
                                <span className="min-w-0 break-words text-sm text-[var(--color-ink)]">
                                  <span className="tabular font-semibold">{item.quantity}x</span> {item.name}
                                </span>
                                <span className="tabular shrink-0 text-sm font-semibold text-[var(--color-ink)]">
                                  ₹{item.line_total}
                                </span>
                              </div>
                              {isHost && (
                                <div className="flex items-center justify-between gap-[var(--space-sm)]">
                                  <span className="tabular text-xs text-[var(--color-muted)]">₹{item.unit_price} each</span>
                                  <div className="flex items-center gap-[var(--space-xs)]">
                                    <button
                                      type="button"
                                      disabled={busy}
                                      aria-label={`Decrease ${item.name} quantity`}
                                      onClick={() => onUpdateQty(item.dish_id, item.quantity - 1)}
                                      className="btn-quiet min-h-8 px-[var(--space-xs)] text-xs"
                                    >
                                      -
                                    </button>
                                    <span className="tabular text-xs font-semibold min-w-4 text-center">{item.quantity}</span>
                                    <button
                                      type="button"
                                      disabled={busy || item.quantity >= 20}
                                      aria-label={`Increase ${item.name} quantity`}
                                      onClick={() => onUpdateQty(item.dish_id, item.quantity + 1)}
                                      className="btn-quiet min-h-8 px-[var(--space-xs)] text-xs"
                                    >
                                      +
                                    </button>
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => onUpdateQty(item.dish_id, 0)}
                                      className="text-xs text-[var(--color-error)] underline underline-offset-2 px-[var(--space-2xs)] cursor-pointer bg-transparent border-0"
                                    >
                                      Remove
                                    </button>
                                  </div>
                                </div>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <ul className="mt-[var(--space-sm)] divide-y divide-[var(--color-rule)] list-none p-0 m-0">
              {items.map((item, idx) => {
                const busy = updatingDishId === item.dish_id;
                return (
                  <li key={`${item.dish_id}-${idx}`} className="py-[var(--space-sm)] flex flex-col gap-[var(--space-xs)]">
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
          )}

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
              ₹{displayTotal}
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

          {!hostGroup && onStartGroup && (
            <button
              type="button"
              disabled={groupBusy}
              aria-busy={groupBusy}
              onClick={onStartGroup}
              className="btn-quiet mt-[var(--space-xs)] w-full min-h-10 text-sm"
            >
              {groupBusy ? 'Opening group link…' : 'Start group order'}
            </button>
          )}
        </>
      )}
    </div>
  );
}
