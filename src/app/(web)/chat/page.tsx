'use client';

import Link from 'next/link';
import { type FormEvent, useCallback, useRef, useState } from 'react';
import { MAX_MESSAGE_CHARS, type Order } from '@/contract';
import { CartPanel } from '@/components/CartPanel';
import { ChatMessageList } from '@/components/ChatMessageList';
import { ChatResults } from '@/components/ChatResults';
import { SecondQuestionPrompt, YesButton } from '@/components/ConfirmActions';
import { OrderTracker } from '@/components/OrderTracker';
import { ProofReceipt } from '@/components/ProofReceipt';
import { RefusalBanner } from '@/components/RefusalBanner';
import { ToolStepTrace } from '@/components/ToolStepTrace';
import { cancelOrder, fetchOrders } from '@/components/lib/api';
import { useOrderStream } from '@/components/lib/order-stream';
import { DEFAULT_CHAT_PROMPT } from '@/components/lib/parse-request';
import { useOrderDesk } from '@/components/lib/use-order-desk';
import { useStreamingChat } from '@/components/lib/use-streaming-chat';

export default function ChatPage() {
  const desk = useOrderDesk();
  const [input, setInput] = useState(DEFAULT_CHAT_PROMPT);
  const [manualOpen, setManualOpen] = useState(false);
  const [liveOrders, setLiveOrders] = useState<Record<string, Order>>({});
  const [streamOrder, setStreamOrder] = useState<Order | null>(null);
  const [cancellingOrderId, setCancellingOrderId] = useState<string | null>(null);
  const [cancelRefusal, setCancelRefusal] = useState<ReturnType<typeof useOrderDesk>['refusal']>(null);
  const [dropRecoveredOrder, setDropRecoveredOrder] = useState<Order | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const sheetRef = useRef<HTMLDialogElement>(null);

  const handleOrderUpdate = useCallback((next: Order) => {
    setLiveOrders((prev) => ({ ...prev, [next.order_id]: next }));
    setStreamOrder(next);
  }, []);

  const handleConnectionDrop = useCallback(() => {
    void desk.syncAfterDrop();
    void fetchOrders().then((res) => {
      if (res.ok && res.orders[0]) {
        const newest = res.orders[0];
        if (Date.now() - new Date(newest.placed_at).getTime() < 5 * 60_000) {
          setDropRecoveredOrder(newest);
          setLiveOrders((prev) => ({ ...prev, [newest.order_id]: newest }));
          setStreamOrder(newest);
        }
      }
    });
  }, [desk]);

  const chat = useStreamingChat({
    onCartPart: desk.setCartFromStream,
    onOrderPart: (order) => {
      setLiveOrders((prev) => ({ ...prev, [order.order_id]: order }));
      setStreamOrder(order);
    },
    onConnectionDrop: handleConnectionDrop,
    onModelUnavailable: () => setManualOpen(true),
  });

  useOrderStream(streamOrder, handleOrderUpdate);

  function openSheet() {
    setSheetOpen(true);
    setTimeout(() => sheetRef.current?.showModal(), 0);
  }

  function closeSheet() {
    sheetRef.current?.close();
    setSheetOpen(false);
  }

  function handleChatSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || chat.isBusy) return;
    setDropRecoveredOrder(null);
    setCancelRefusal(null);
    void chat.sendText(trimmed);
    setInput('');
  }

  function handleManualSearch(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void desk.submitSearch();
  }

  function handlePreview() {
    closeSheet();
    setManualOpen(true);
    void desk.runPreview();
  }

  async function handleCancelStreamOrder(orderId: string) {
    setCancellingOrderId(orderId);
    setCancelRefusal(null);
    const res = await cancelOrder(orderId);
    setCancellingOrderId(null);
    if (!res.ok) {
      setCancelRefusal(res.refusal);
      return;
    }
    setLiveOrders((prev) => ({ ...prev, [orderId]: res }));
    if (streamOrder?.order_id === orderId) setStreamOrder(res);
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
        <div className="flex flex-wrap items-center gap-[var(--space-md)] text-sm">
          <button
            type="button"
            onClick={() => {
              chat.startNewChat();
              setDropRecoveredOrder(null);
              setStreamOrder(null);
              setCancelRefusal(null);
            }}
            className="btn-quiet min-h-10 px-[var(--space-sm)] text-sm"
          >
            New chat
          </button>
          <button
            type="button"
            aria-expanded={manualOpen}
            onClick={() => setManualOpen((v) => !v)}
            className="btn-quiet min-h-10 px-[var(--space-sm)] text-sm"
          >
            {manualOpen ? 'Hide manual search' : 'Manual search'}
          </button>
          <Link href="/profile" className="font-semibold text-[var(--color-accent)] underline underline-offset-4">
            Edit profile rules
          </Link>
        </div>
      </div>

      <div className="mt-[var(--space-lg)] grid grid-cols-1 gap-[var(--space-xl)] lg:grid-cols-12 items-start">
        <div className="lg:col-span-8 flex flex-col gap-[var(--space-md)]">
          <form onSubmit={handleChatSubmit} className="ledger-card p-[var(--space-md)]">
            <label htmlFor="chat-prompt" className="block text-sm font-semibold text-[var(--color-ink)]">
              Ask Genie to order for you
            </label>
            <div className="mt-[var(--space-xs)] flex flex-col gap-[var(--space-sm)] sm:flex-row">
              <input
                id="chat-prompt"
                type="text"
                maxLength={MAX_MESSAGE_CHARS}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Order something spicy under ₹300, no peanuts..."
                className="field-input flex-1"
              />
              {chat.isBusy ? (
                <button type="button" onClick={() => void chat.stop()} className="btn-quiet">
                  Stop
                </button>
              ) : (
                <button type="submit" disabled={!input.trim()} className="btn-primary">
                  Send
                </button>
              )}
            </div>
            <p className="mt-[var(--space-xs)] text-xs text-[var(--color-muted)]">
              Streams replies, tool checks, proof receipt, and live order tracking over MCP.
            </p>
          </form>

          {chat.parsedHttpError && <RefusalBanner refusal={chat.parsedHttpError} />}

          {chat.error && !chat.parsedHttpError && (
            <div
              role="alert"
              className="rounded-[var(--radius-card)] border border-[var(--color-error)] bg-[var(--color-error-soft)] p-[var(--space-md)] text-[var(--color-ink)]"
            >
              <p className="text-sm font-semibold text-[var(--color-error)]">Connection interrupted</p>
              <p className="mt-[var(--space-2xs)] text-base">
                The chat stream stopped before finishing. Your cart and recent orders were refreshed from the server.
              </p>
              {chat.canRetryHttp && (
                <button
                  type="button"
                  disabled={chat.isBusy}
                  onClick={() => void chat.retryLast()}
                  className="btn-quiet mt-[var(--space-sm)] min-h-10 px-[var(--space-md)] text-sm"
                >
                  Try again
                </button>
              )}
            </div>
          )}

          {cancelRefusal && <RefusalBanner refusal={cancelRefusal} />}

          {dropRecoveredOrder && !chat.messages.some((m) => m.parts.some((p) => p.type === 'data-order')) && (
            <OrderTracker
              order={liveOrders[dropRecoveredOrder.order_id] ?? dropRecoveredOrder}
              cancelling={cancellingOrderId === dropRecoveredOrder.order_id}
              onCancel={(id) => void handleCancelStreamOrder(id)}
            />
          )}

          {chat.messages.length > 0 && (
            <ChatMessageList
              messages={chat.messages}
              isBusy={chat.isBusy}
              yesBusyReceiptId={chat.yesBusyReceiptId}
              nowMs={chat.nowMs}
              activeMenu={desk.activeMenu}
              menuLoadingId={desk.menuLoadingId}
              addingDishId={desk.addingDishId}
              liveOrders={liveOrders}
              cancellingOrderId={cancellingOrderId}
              onSendOption={(text) => void chat.sendText(text)}
              onConfirmReceipt={(receiptId) => void chat.confirmReceipt(receiptId)}
              onRetry={() => void chat.retryLast()}
              onOpenManual={() => setManualOpen(true)}
              onAddDish={(dishId) => void desk.addDish(dishId, false)}
              onOpenMenu={(rid) => void desk.openMenu(rid)}
              onCloseMenu={() => desk.setActiveMenu(null)}
              onCancelOrder={(id) => void handleCancelStreamOrder(id)}
            />
          )}

          {manualOpen && (
            <section aria-label="Manual search and checkout" className="border-t border-[var(--color-rule)] pt-[var(--space-md)] flex flex-col gap-[var(--space-md)]">
              <form onSubmit={handleManualSearch} className="ledger-card p-[var(--space-md)]">
                <label htmlFor="manual-prompt" className="block text-sm font-semibold text-[var(--color-ink)]">
                  Manual dish search (no AI model needed)
                </label>
                <div className="mt-[var(--space-xs)] flex flex-col gap-[var(--space-sm)] sm:flex-row">
                  <input
                    id="manual-prompt"
                    type="text"
                    value={desk.prompt}
                    onChange={(e) => desk.setPrompt(e.target.value)}
                    className="field-input flex-1"
                  />
                  <button type="submit" disabled={desk.searching} aria-busy={desk.searching} className="btn-primary">
                    {desk.searching ? 'Checking…' : 'Find dishes'}
                  </button>
                </div>
              </form>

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
            </section>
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
