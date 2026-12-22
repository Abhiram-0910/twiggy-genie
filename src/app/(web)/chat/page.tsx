'use client';

import Link from 'next/link';
import { type FormEvent, useRef, useState } from 'react';
import { CartPanel } from '@/components/CartPanel';
import { ChatResults } from '@/components/ChatResults';
import { SecondQuestionPrompt, YesButton } from '@/components/ConfirmActions';
import { OrderTracker } from '@/components/OrderTracker';
import { ProofReceipt } from '@/components/ProofReceipt';
import { RefusalBanner } from '@/components/RefusalBanner';
import { ToolStepTrace } from '@/components/ToolStepTrace';
import { useOrderDesk } from '@/components/lib/use-order-desk';

export default function ChatPage() {
  const desk = useOrderDesk();
  const [sheetOpen, setSheetOpen] = useState(false);
  const sheetRef = useRef<HTMLDialogElement>(null);

  function openSheet() {
    setSheetOpen(true);
    setTimeout(() => sheetRef.current?.showModal(), 0);
  }

  function closeSheet() {
    sheetRef.current?.close();
    setSheetOpen(false);
  }

  function handleSearchSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void desk.submitSearch();
  }

  function handlePreview() {
    closeSheet();
    void desk.runPreview();
  }

  const cartProps = {
    cart: desk.cart,
    loading: desk.cartLoading,
    error: desk.cartError,
    onRetry: () => void desk.retryCart(),
    updatingDishId: desk.updatingDishId,
    previewing: desk.previewing,
    maxTotal: desk.maxTotal,
    maxEta: desk.maxEta,
    onMaxTotalChange: desk.setMaxTotal,
    onMaxEtaChange: desk.setMaxEta,
    onUpdateQty: (dishId: string, qty: number) => void desk.updateQty(dishId, qty),
    onPreview: handlePreview,
  };

  return (
    <div className="container-ledger py-[var(--space-lg)] pb-[var(--space-3xl)] lg:pb-[var(--space-xl)]">
      <div className="flex flex-wrap items-baseline justify-between gap-[var(--space-sm)] border-b border-[var(--color-rule)] pb-[var(--space-sm)]">
        <div>
          <h1 className="text-2xl font-semibold text-[var(--color-ink)]">Order desk</h1>
          {desk.profile && (
            <p className="mt-[var(--space-2xs)] text-sm text-[var(--color-ink-2)]">
              Active rules: {desk.profile.city}, {desk.profile.diet}
              {desk.profile.allergens.length > 0 ? `, no ${desk.profile.allergens.join(', ')}` : ''}
              {desk.profile.budget !== null ? `, budget ₹${desk.profile.budget}` : ''}
            </p>
          )}
        </div>
        <Link href="/profile" className="text-sm font-semibold text-[var(--color-accent)] underline underline-offset-4">
          Edit profile rules
        </Link>
      </div>

      <div className="mt-[var(--space-lg)] grid grid-cols-1 gap-[var(--space-xl)] lg:grid-cols-12 items-start">
        <div className="lg:col-span-8 flex flex-col gap-[var(--space-md)]">
          <form onSubmit={handleSearchSubmit} className="ledger-card p-[var(--space-md)]">
            <label htmlFor="chat-prompt" className="block text-sm font-semibold text-[var(--color-ink)]">
              What do you want to order?
            </label>
            <div className="mt-[var(--space-xs)] flex flex-col gap-[var(--space-sm)] sm:flex-row">
              <input
                id="chat-prompt"
                type="text"
                value={desk.prompt}
                onChange={(e) => desk.setPrompt(e.target.value)}
                className="field-input flex-1"
              />
              <button type="submit" disabled={desk.searching} aria-busy={desk.searching} className="btn-primary">
                {desk.searching ? 'Checking…' : 'Find dishes'}
              </button>
            </div>
            <p className="mt-[var(--space-xs)] text-xs text-[var(--color-muted)]">
              Searches the menu catalogue and runs checkout rules against your profile.
            </p>
          </form>

          {desk.submittedPrompt && (
            <div className="ledger-well p-[var(--space-md)]">
              <p className="text-xs font-semibold text-[var(--color-muted)]">You asked</p>
              <p className="mt-[var(--space-2xs)] text-base text-[var(--color-ink)]">{desk.submittedPrompt}</p>
            </div>
          )}

          {(desk.rules.diet || desk.rules.exclude_allergens) && (
            <p className="rounded-[var(--radius-sm)] bg-[var(--color-paper-2)] p-[var(--space-sm)] text-sm text-[var(--color-ink)]">
              Asked for in this order: {[desk.rules.diet && `diet ${desk.rules.diet}`, desk.rules.exclude_allergens && `no ${desk.rules.exclude_allergens.join(', ')}`].filter(Boolean).join('; ')}.
              Checked in search, cart, receipt and order until you order or empty the cart.
            </p>
          )}

          <ToolStepTrace steps={desk.steps} />

          {desk.refusal && (
            <RefusalBanner
              refusal={desk.refusal}
              replacing={desk.replacingCart}
              onReplaceCart={desk.pendingDishId ? () => void desk.addDish(desk.pendingDishId!, true) : undefined}
            />
          )}

          {desk.placedOrder && (
            <div className="flex flex-col gap-[var(--space-sm)]">
              <OrderTracker
                order={desk.placedOrder}
                cancelling={desk.cancellingOrder}
                onCancel={(orderId) => void desk.cancelPlacedOrder(orderId)}
              />
              <div>
                <Link href="/orders" className="btn-quiet">
                  Open full order simulator page
                </Link>
              </div>
            </div>
          )}

          {desk.secondQuestion && desk.preview && (
            <SecondQuestionPrompt
              refusal={desk.secondQuestion}
              total={desk.preview.receipt.total}
              submitting={desk.placing}
              onConfirmSecond={(newId) => void desk.confirmOrder(newId)}
              onCancel={desk.cancelSecondQuestion}
            />
          )}

          {desk.preview && !desk.placedOrder && (
            <div className="flex flex-col gap-[var(--space-sm)]">
              <ProofReceipt preview={desk.preview} />
              {!desk.secondQuestion && (
                <YesButton
                  total={desk.preview.receipt.total}
                  submitting={desk.placing}
                  onConfirm={() => void desk.confirmOrder(desk.preview!.confirmation_id)}
                />
              )}
            </div>
          )}

          {desk.searchResult && (
            <ChatResults
              result={desk.searchResult}
              activeMenu={desk.activeMenu}
              menuLoadingId={desk.menuLoadingId}
              addingDishId={desk.addingDishId}
              onAddDish={(dishId) => void desk.addDish(dishId, false)}
              onOpenMenu={(rid) => void desk.openMenu(rid)}
              onCloseMenu={() => desk.setActiveMenu(null)}
            />
          )}
        </div>

        <aside aria-label="Live cart" className="hidden lg:block lg:col-span-4 lg:sticky lg:top-[var(--space-md)]">
          <CartPanel {...cartProps} idPrefix="desktop-cart" />
        </aside>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--color-rule)] bg-[var(--color-surface)] p-[var(--space-sm)] lg:hidden">
        <div className="container-ledger flex items-center justify-between gap-[var(--space-sm)] px-0">
          <div className="flex items-baseline gap-[var(--space-xs)] text-sm">
            <span className="font-semibold text-[var(--color-ink)]">
              Cart: {desk.cart?.item_count ?? 0} {(desk.cart?.item_count ?? 0) === 1 ? 'item' : 'items'}
            </span>
            <span className="tabular font-semibold text-[var(--color-accent)]">
              ₹{desk.cart?.total ?? 0}
            </span>
          </div>
          <button type="button" onClick={openSheet} className="btn-primary min-h-11 px-[var(--space-md)] text-sm">
            Open cart sheet
          </button>
        </div>
      </div>

      <dialog ref={sheetRef} onClose={() => setSheetOpen(false)} className="sheet-dialog" aria-label="Cart sheet">
        <div className="flex items-center justify-between border-b border-[var(--color-rule)] pb-[var(--space-sm)] mb-[var(--space-sm)]">
          <span className="font-serif text-lg font-semibold text-[var(--color-ink)]">Cart sheet</span>
          <button type="button" onClick={closeSheet} className="btn-quiet min-h-10 px-[var(--space-sm)] text-sm">
            Close
          </button>
        </div>
        {sheetOpen && (
          <div className="overflow-y-auto max-h-[70dvh]">
            <CartPanel {...cartProps} idPrefix="sheet-cart" />
          </div>
        )}
      </dialog>
    </div>
  );
}
