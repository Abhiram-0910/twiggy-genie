'use client';

import Link from 'next/link';
import { type FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { type Cart, type ChatReceipt, type ChatStep, type Diet, MAX_MESSAGE_CHARS, type Order, type SearchInput } from '@/contract';
import { parseAllergies, stricter } from '@/domain/guard';
import { CartPanel } from '@/components/CartPanel';
import { ChatMessageList } from '@/components/ChatMessageList';
import { ChatResults } from '@/components/ChatResults';
import { SecondQuestionPrompt, YesButton } from '@/components/ConfirmActions';
import { PENDING_CHAT_PROMPT_KEY } from '@/components/GuestStartButton';
import { OrderTracker } from '@/components/OrderTracker';
import { ProofReceipt } from '@/components/ProofReceipt';
import { RefusalBanner } from '@/components/RefusalBanner';
import { ToolStepTrace } from '@/components/ToolStepTrace';
import { cancelOrder, fetchOrders } from '@/components/lib/api';
import { useOrderStream } from '@/components/lib/order-stream';
import { DEFAULT_CHAT_PROMPT, parseChatSearch } from '@/components/lib/parse-request';
import { useOrderDesk } from '@/components/lib/use-order-desk';
import { useStreamingChat } from '@/components/lib/use-streaming-chat';

/** An answer runs up to 45 seconds on the server, also when the page no longer listens. */
const LOOK_AGAIN_MS = [0, 5_000, 20_000, 50_000];
const contents = (cart: Cart | null) => (cart?.items ?? []).map(({ dish_id, quantity }) => `${dish_id}:${quantity}`).join();

type OrderWishLimits = Partial<Pick<SearchInput, 'city' | 'diet' | 'exclude_allergens' | 'max_price' | 'max_eta_minutes' | 'min_spice' | 'max_spice' | 'cuisine' | 'veg_only'>>;

/** One status stream for each order, so a second order does not freeze the first. */
function LiveOrder({ order, onUpdate }: { order: Order; onUpdate: (next: Order) => void }) {
  useOrderStream(order, onUpdate);
  return null;
}

export default function ChatPage() {
  const desk = useOrderDesk();
  const [input, setInput] = useState(DEFAULT_CHAT_PROMPT);
  const [manualOpen, setManualOpen] = useState(false);
  const [liveOrders, setLiveOrders] = useState<Record<string, Order>>({});
  const [cancellingOrderId, setCancellingOrderId] = useState<string | null>(null);
  const [cancelRefusal, setCancelRefusal] = useState<ReturnType<typeof useOrderDesk>['refusal']>(null);
  const [dropRecoveredOrder, setDropRecoveredOrder] = useState<Order | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const sheetRef = useRef<HTMLDialogElement>(null);
  const autoRanRef = useRef(false);
  const knownOrders = useRef(new Set<string>());
  const [cartAtSend, setCartAtSend] = useState('');
  const [retryNote, setRetryNote] = useState<string | null>(null);
  const [orderLimits, setOrderLimits] = useState<OrderWishLimits>({});
  const { syncAfterDrop, hearChatRules, forgetChatRules } = desk;

  const handleOrderUpdate = useCallback((next: Order) => {
    knownOrders.current.add(next.order_id);
    setLiveOrders((prev) => ({ ...prev, [next.order_id]: next }));
    if (next.status === 'PLACED') {
      setOrderLimits((prev) => ({
        ...(prev.diet && { diet: prev.diet }),
        ...(prev.exclude_allergens && { exclude_allergens: prev.exclude_allergens }),
      }));
    }
  }, []);

  /** Loads cart and orders. Shows an order that the page has not heard of. */
  const syncWithServer = useCallback(async () => {
    const [cart, res] = await Promise.all([syncAfterDrop(), fetchOrders()]);
    const newest = res.ok ? res.orders[0] : undefined;
    const isNew = Boolean(newest && !knownOrders.current.has(newest.order_id)
      && Date.now() - new Date(newest.placed_at).getTime() < 5 * 60_000);
    if (newest && isNew) {
      setDropRecoveredOrder(newest);
      handleOrderUpdate(newest);
    }
    return { cart, isNew };
  }, [syncAfterDrop, handleOrderUpdate]);

  const handleConnectionDrop = useCallback(() => {
    for (const ms of LOOK_AGAIN_MS) setTimeout(() => void syncWithServer(), ms);
  }, [syncWithServer]);

  const handleStepArgs = useCallback((step: ChatStep) => {
    const args = step.args as Partial<SearchInput> & { max_total?: number };
    setOrderLimits((prev) => ({
      ...prev,
      ...(args.city && { city: args.city }),
      ...(typeof args.max_price === 'number' && { max_price: args.max_price }),
      ...(typeof args.max_total === 'number' && { max_price: args.max_total }),
      ...(typeof args.max_eta_minutes === 'number' && { max_eta_minutes: args.max_eta_minutes }),
      ...(typeof args.min_spice === 'number' && { min_spice: args.min_spice }),
      ...(typeof args.max_spice === 'number' && { max_spice: args.max_spice }),
      ...(args.cuisine && { cuisine: args.cuisine }),
      ...(args.veg_only && { veg_only: true }),
    }));
  }, []);

  const handleReceiptPart = useCallback((receipt: ChatReceipt) => {
    desk.clearPreview();
    if (receipt.receipt.asked_for) {
      const { diet, allergens, unlabelled_allergies } = receipt.receipt.asked_for;
      hearChatRules({
        ...(diet && { diet }),
        ...(allergens.length + unlabelled_allergies.length > 0 && {
          exclude_allergens: [...allergens, ...unlabelled_allergies],
        }),
      });
    }
  }, [desk, hearChatRules]);

  const chat = useStreamingChat({
    onCartPart: (cart) => {
      desk.setCartFromStream(cart);
      if (cart.asked_for) {
        const { diet, allergens, unlabelled_allergies } = cart.asked_for;
        hearChatRules({
          ...(diet && { diet }),
          ...(allergens.length + unlabelled_allergies.length > 0 && {
            exclude_allergens: [...allergens, ...unlabelled_allergies],
          }),
        });
      }
    },
    onOrderPart: handleOrderUpdate,
    onReceiptPart: handleReceiptPart,
    onRules: hearChatRules,
    onStepPart: handleStepArgs,
    onConnectionDrop: handleConnectionDrop,
    onModelUnavailable: () => setManualOpen(true),
  });

  /** Every new message goes through here. A retry does not, so the mark stays at the cart of the first try. */
  const beginMessage = useCallback((text?: string) => {
    setCartAtSend(contents(desk.cart));
    setDropRecoveredOrder(null);
    setCancelRefusal(null);
    setRetryNote(null);
    if (text) {
      const parsed = parseChatSearch(text).input;
      const parsedAllergies = parsed.exclude_allergens?.length
        ? parseAllergies(parsed.exclude_allergens)
        : null;
      const parsedAvoided = parsedAllergies
        ? [...parsedAllergies.allergens, ...parsedAllergies.unlabelled_allergies]
        : [];
      setOrderLimits((prev) => ({
        ...prev,
        ...(parsed.city && { city: parsed.city }),
        ...(parsed.diet && { diet: prev.diet ? stricter(prev.diet, parsed.diet) : parsed.diet }),
        ...(parsedAvoided.length > 0 && {
          exclude_allergens: [...new Set([...(prev.exclude_allergens ?? []), ...parsedAvoided])],
        }),
        ...(parsed.max_price !== undefined && { max_price: parsed.max_price }),
        ...(parsed.max_eta_minutes !== undefined && { max_eta_minutes: parsed.max_eta_minutes }),
        ...(parsed.min_spice !== undefined && { min_spice: parsed.min_spice }),
        ...(parsed.max_spice !== undefined && { max_spice: parsed.max_spice }),
        ...(parsed.cuisine && { cuisine: parsed.cuisine }),
        ...(parsed.veg_only && { veg_only: true }),
      }));
    }
  }, [desk.cart]);

  const { sendText, confirmReceipt } = chat;
  const send = useCallback((text: string) => {
    beginMessage(text);
    void sendText(text);
  }, [beginMessage, sendText]);
  const confirm = useCallback((receiptId: string) => {
    beginMessage();
    void confirmReceipt(receiptId);
  }, [beginMessage, confirmReceipt]);

  useEffect(() => {
    if (autoRanRef.current) return;
    // A render before the timer fires clears it, so the prompt is taken only at the moment it is sent.
    const timer = setTimeout(() => {
      autoRanRef.current = true;
      try {
        const pending = window.sessionStorage.getItem(PENDING_CHAT_PROMPT_KEY)?.trim();
        if (!pending) return;
        window.sessionStorage.removeItem(PENDING_CHAT_PROMPT_KEY);
        setInput('');
        send(pending);
      } catch {
        // Ignore storage errors.
      }
    }, 0);
    return () => clearTimeout(timer);
  }, [send]);

  /** After a lost connection the server may have done the work already. Sending again would do it twice. */
  async function retryAfterDrop() {
    const { cart, isNew } = await syncWithServer();
    if (isNew || dropRecoveredOrder || (cart && contents(cart) !== cartAtSend)) {
      chat.clearError();
      setRetryNote('Genie had already done something when the connection broke, so your message was not sent again. Please look at your cart and orders, then go on.');
      return;
    }
    void chat.retryLast();
  }

  const headRulesText = useMemo(() => {
    if (!desk.profile) return null;
    const p = desk.profile;
    const city = orderLimits.city ?? p.city;
    const diet = [desk.rules.diet, orderLimits.diet].reduce<Diet>(
      (acc, next) => (next ? stricter(acc, next) : acc),
      p.diet,
    );
    const avoided = [...new Set([
      ...p.allergens,
      ...p.unlabelled_allergies,
      ...(desk.rules.exclude_allergens ?? []),
      ...(orderLimits.exclude_allergens ?? []),
      ...(desk.cart?.asked_for?.allergens ?? []),
      ...(desk.cart?.asked_for?.unlabelled_allergies ?? []),
    ])];
    const parts: string[] = [city, diet];
    if (avoided.length > 0) parts.push(`no ${avoided.join(', ')}`);
    if (orderLimits.max_price !== undefined) {
      parts.push(`up to ₹${orderLimits.max_price}`);
    } else if (desk.maxTotal.trim()) {
      parts.push(`up to ₹${desk.maxTotal.trim()}`);
    } else if (p.budget !== null) {
      parts.push(`budget ₹${p.budget}`);
    }
    const etaLimit = orderLimits.max_eta_minutes ?? (desk.maxEta.trim() ? Number(desk.maxEta.trim()) : undefined);
    if (etaLimit) parts.push(`within ${etaLimit} min`);
    if (orderLimits.min_spice !== undefined) parts.push(`spice ${orderLimits.min_spice}+`);
    else if (orderLimits.max_spice !== undefined) parts.push(`spice <= ${orderLimits.max_spice}`);
    if (orderLimits.cuisine) parts.push(orderLimits.cuisine);
    return parts.join(', ');
  }, [desk.profile, desk.rules, desk.cart, desk.maxTotal, desk.maxEta, orderLimits]);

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
    send(trimmed);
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
  }

  const cartProps = {
    cart: desk.cart,
    loading: desk.cartLoading,
    error: desk.cartError,
    onRetry: () => void desk.retryCart(),
    updatingDishId: desk.updatingDishId,
    previewing: desk.previewing,
    quietPreview: !manualOpen,
    maxTotal: desk.maxTotal,
    maxEta: desk.maxEta,
    onMaxTotalChange: desk.setMaxTotal,
    onMaxEtaChange: desk.setMaxEta,
    onUpdateQty: (dishId: string, qty: number) => void desk.updateQty(dishId, qty),
    onPreview: handlePreview,
  };

  return (
    <div className="container-ledger py-[var(--space-xs)] sm:py-[var(--space-md)] pb-[calc(5rem+env(safe-area-inset-bottom,0px))] lg:pb-[var(--space-xl)]">
      <div className="flex flex-wrap items-baseline justify-between gap-x-[var(--space-sm)] gap-y-[var(--space-3xs)] border-b border-[var(--color-rule)] pb-[var(--space-xs)]">
        <div className="min-w-0">
          <div className="flex items-baseline justify-between gap-[var(--space-sm)]">
            <h1 className="text-lg sm:text-2xl font-bold text-[var(--color-ink)]">Order desk</h1>
          </div>
          {headRulesText && (
            <p className="text-xs sm:text-sm text-[var(--color-ink-2)] leading-snug" data-testid="order-rules-headline">
              Rules for this order: {headRulesText}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-[var(--space-xs)] sm:gap-[var(--space-sm)] text-xs sm:text-sm">
          <button
            type="button"
            onClick={() => {
              if (chat.isBusy) handleConnectionDrop();
              chat.startNewChat();
              forgetChatRules();
              setOrderLimits({});
              setDropRecoveredOrder(null);
              setLiveOrders({});
              setCancelRefusal(null);
              setRetryNote(null);
            }}
            className="btn-quiet min-h-8 sm:min-h-9 px-[var(--space-xs)] sm:px-[var(--space-sm)] text-xs sm:text-sm"
          >
            New chat
          </button>
          <button
            type="button"
            aria-expanded={manualOpen}
            onClick={() => setManualOpen((v) => !v)}
            className="btn-quiet min-h-8 sm:min-h-9 px-[var(--space-xs)] sm:px-[var(--space-sm)] text-xs sm:text-sm"
          >
            {manualOpen ? 'Hide manual search' : 'Manual search'}
          </button>
          <Link href="/profile" className="font-semibold text-[var(--color-accent)] underline underline-offset-4">
            Edit profile rules
          </Link>
        </div>
      </div>

      <div className="mt-[var(--space-sm)] sm:mt-[var(--space-md)] grid grid-cols-1 gap-[var(--space-lg)] lg:grid-cols-12 items-start">
        <div className="lg:col-span-8 flex flex-col gap-[var(--space-sm)] min-w-0">
          {desk.refusal && (
            // It can come from a button far down in the results, so it stays in view.
            <div className="sticky top-[var(--space-sm)] z-20">
              <RefusalBanner
                refusal={desk.refusal}
                replacing={desk.replacingCart}
                onReplaceCart={desk.pendingDishId ? () => void desk.addDish(desk.pendingDishId!, true) : undefined}
              />
            </div>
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
              onSendOption={send}
              onConfirmReceipt={confirm}
              onRetry={() => void chat.retryLast()}
              onOpenManual={() => setManualOpen(true)}
              onAddDish={(dishId) => void desk.addDish(dishId, false)}
              onOpenMenu={(rid) => void desk.openMenu(rid)}
              onCloseMenu={() => desk.setActiveMenu(null)}
              onCancelOrder={(id) => void handleCancelStreamOrder(id)}
            />
          )}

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
                  onClick={() => void retryAfterDrop()}
                  className="btn-quiet mt-[var(--space-sm)] min-h-10 px-[var(--space-md)] text-sm"
                >
                  Try again
                </button>
              )}
            </div>
          )}

          {retryNote && <p role="status" className="ledger-well p-[var(--space-md)] text-base text-[var(--color-ink)]">{retryNote}</p>}

          {Object.values(liveOrders).map((order) => <LiveOrder key={order.order_id} order={order} onUpdate={handleOrderUpdate} />)}

          {cancelRefusal && <RefusalBanner refusal={cancelRefusal} />}

          {dropRecoveredOrder && !chat.messages.some((m) => m.parts.some((p) => p.type === 'data-order' && (p.data as Order).order_id === dropRecoveredOrder.order_id)) && (
            <OrderTracker
              order={liveOrders[dropRecoveredOrder.order_id] ?? dropRecoveredOrder}
              cancelling={cancellingOrderId === dropRecoveredOrder.order_id}
              onCancel={(id) => void handleCancelStreamOrder(id)}
            />
          )}

          <form onSubmit={handleChatSubmit} className="ledger-card p-[var(--space-sm)] sm:p-[var(--space-md)] lg:sticky lg:bottom-[var(--space-sm)] lg:z-10">
            <label htmlFor="chat-prompt" className="block text-sm font-semibold text-[var(--color-ink)]">
              Ask Genie to order for you
            </label>
            <div className="mt-[var(--space-xs)] flex flex-col gap-[var(--space-xs)] sm:flex-row">
              <input
                id="chat-prompt"
                type="text"
                maxLength={MAX_MESSAGE_CHARS}
                enterKeyHint="send"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Order something spicy under ₹300, no peanuts…"
                className="field-input flex-1"
              />
              {chat.isBusy ? (
                <button
                  type="button"
                  disabled={chat.yesBusyReceiptId !== null}
                  onClick={() => {
                    void chat.stop();
                    handleConnectionDrop();
                  }}
                  className="btn-quiet"
                >
                  {chat.yesBusyReceiptId ? 'Placing order…' : 'Stop'}
                </button>
              ) : (
                <button type="submit" disabled={!input.trim()} className="btn-primary">
                  Send
                </button>
              )}
            </div>
            <p className="mt-[var(--space-2xs)] text-xs text-[var(--color-muted)]">
              Streams replies, tool checks, bill-book receipt, and live order tracking over MCP.
            </p>
          </form>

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
                    enterKeyHint="search"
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

              {(desk.rules.diet || desk.rules.exclude_allergens) && (
                <p className="text-sm text-[var(--color-ink-2)]">
                  Asked for in this order: {[desk.rules.diet, desk.rules.exclude_allergens && `no ${desk.rules.exclude_allergens.join(', ')}`].filter(Boolean).join(', ')}
                </p>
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

        <aside aria-label="Live cart" className="hidden lg:block lg:col-span-4 lg:sticky lg:top-[var(--space-md)] min-w-0">
          <CartPanel {...cartProps} idPrefix="desktop-cart" />
        </aside>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--color-rule)] bg-[var(--color-surface)] px-[var(--space-md)] pt-[var(--space-xs)] pb-[calc(var(--space-xs)+env(safe-area-inset-bottom,0px))] lg:hidden">
        <div className="flex items-center justify-between gap-[var(--space-xs)]">
          <div className="flex items-baseline gap-[var(--space-xs)] text-sm">
            <span className="font-semibold text-[var(--color-ink)]">
              Cart: {desk.cart?.item_count ?? 0} {(desk.cart?.item_count ?? 0) === 1 ? 'item' : 'items'}
            </span>
            <span className="tabular font-semibold text-[var(--color-accent)]">
              ₹{desk.cart?.total ?? 0}
            </span>
          </div>
          <button
            type="button"
            onClick={openSheet}
            className="btn-quiet min-h-10 px-[var(--space-sm)] text-sm"
          >
            Open cart sheet
          </button>
        </div>
      </div>

      <dialog ref={sheetRef} onClose={() => setSheetOpen(false)} className="sheet-dialog" aria-label="Cart sheet">
        <div className="flex items-center justify-between border-b border-[var(--color-rule)] pb-[var(--space-sm)] mb-[var(--space-sm)]">
          <span className="font-display text-lg font-bold text-[var(--color-ink)]">Cart sheet</span>
          <button type="button" onClick={closeSheet} className="btn-quiet min-h-10 px-[var(--space-sm)] text-sm">
            Close
          </button>
        </div>
        {sheetOpen && (
          <div className="overflow-y-auto overscroll-contain max-h-[70dvh]">
            <CartPanel {...cartProps} idPrefix="sheet-cart" />
          </div>
        )}
      </dialog>
    </div>
  );
}
