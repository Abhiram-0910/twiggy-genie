'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AskedFor, AskInput, Cart, Receipt } from '@/contract';
import { NEW_ORDER_EVENT } from '@/components/SiteHeader';
import { DEFAULT_CHAT_PROMPT } from './parse-request';
import { takePendingPrompt } from './pending-prompt';
import { readTurns } from './read-turns';
import { billInTill, chatBill, isFriendLine, type LiveBill } from './till-state';
import { useChatOrders } from './use-chat-orders';
import { useOrderDesk } from './use-order-desk';
import { useOrderRules } from './use-order-rules';
import { useStreamingChat } from './use-streaming-chat';
import { isSpokenYes, useVoice } from './use-voice';

/** Only the host's own lines: friends change theirs at any time, and that is nothing Genie did. */
const contents = (cart: Cart | null) => (cart?.items ?? []).filter(({ name }) => !isFriendLine(name))
  .map(({ dish_id, quantity }) => `${dish_id}:${quantity}`).join();
const asInput = ({ diet, allergens, unlabelled_allergies }: AskedFor): AskInput => {
  const foods = [...allergens, ...unlabelled_allergies];
  return { ...(diet && { diet }), ...(foods.length > 0 && { exclude_allergens: foods }) };
};

/** Everything behind the chat page: what was said, the bill in the till, the orders and what the user does by hand. */
export function useGenieDesk() {
  const desk = useOrderDesk();
  const { syncAfterDrop, hearChatRules, forgetChatRules, refreshSuggestions, refreshHostGroup } = desk;
  const rules = useOrderRules(desk);
  const { endOrder, readMessage } = rules;
  const [input, setInput] = useState(DEFAULT_CHAT_PROMPT);
  const [spoken, setSpoken] = useState(false);
  const [spokenNotice, setSpokenNotice] = useState<string | null>(null);
  const [manualOpen, setManualOpen] = useState(false);
  const [cartAtSend, setCartAtSend] = useState('');
  const [dropNote, setDropNote] = useState<string | null>(null);
  const [editedId, setEditedId] = useState<string | null>(null);
  const billRef = useRef<Receipt | null>(null);
  const pendingTaken = useRef(false);

  const voice = useVoice({
    onTranscript: (heard) => {
      setInput(heard);
      setSpoken(true);
      setSpokenNotice(null);
    },
  });
  const onNewOrder = useCallback(() => {
    endOrder();
    void refreshSuggestions();
    void refreshHostGroup();
  }, [endOrder, refreshSuggestions, refreshHostGroup]);
  const orders = useChatOrders({ billRef, syncCart: syncAfterDrop, onNewOrder });
  const { beginMessage } = orders;

  const chat = useStreamingChat({
    onCartPart: (cart) => {
      desk.setCartFromStream(cart);
      if (cart.asked_for) hearChatRules(asInput(cart.asked_for));
    },
    onReceiptPart: ({ receipt }) => {
      desk.clearPreview();
      if (receipt.asked_for) hearChatRules(asInput(receipt.asked_for));
    },
    onOrderPart: (order) => orders.hearOrder(order),
    onChatRulesPart: rules.setServerRules,
    onRules: hearChatRules,
    onStepPart: rules.readStep,
    onConnectionDrop: orders.lookAgain,
    onModelUnavailable: () => setManualOpen(true),
  });
  const { sendText, messages, isBusy } = chat;

  const { bill, gone } = billInTill({ messages, isBusy, nowMs: chat.nowMs, preview: desk.preview, cart: desk.cart, editedId });
  useEffect(() => {
    billRef.current = bill?.receipt ?? null;
  });
  const turns = useMemo(() => readTurns(messages), [messages]);
  const onBill = new Set((bill?.receipt.items ?? desk.cart?.items ?? []).map(({ dish_id }) => dish_id));

  /** Every new message goes through here. A retry does not, so the mark stays at the cart of the first try. */
  const begin = useCallback(() => {
    setCartAtSend(contents(desk.cart));
    setDropNote(null);
    beginMessage();
  }, [desk.cart, beginMessage]);
  const send = useCallback((text: string, wasSpoken = false) => {
    begin();
    readMessage(text);
    void sendText(text, wasSpoken ? { spoken: true } : undefined);
  }, [begin, readMessage, sendText]);

  useEffect(() => {
    if (pendingTaken.current) return;
    // A render before the timer fires clears it, so the prompt is taken only at the moment it is sent.
    const timer = setTimeout(() => {
      pendingTaken.current = true;
      const pending = takePendingPrompt();
      if (!pending) return;
      setInput('');
      send(pending.text, pending.spoken);
    }, 0);
    return () => clearTimeout(timer);
  }, [send]);

  function submit() {
    const text = input.trim();
    if (!text || isBusy) return;
    voice.cancelListening(); // a late result must not fill the box again with what was just sent
    // Without a bill on the page a spoken yes answers a question of Genie. The server never orders on it.
    const yes = document.querySelector<HTMLButtonElement>('[data-yes-button="true"]');
    if (spoken && yes && isSpokenYes(text)) {
      setSpokenNotice('A spoken yes never places an order. Press the Yes button of the bill.');
      // While the paper still comes out, the button is hidden and cannot take the focus: show the whole bill at once.
      yes.closest('.till')?.getAnimations({ subtree: true }).forEach((animation) => animation.finish());
      yes.focus();
      return;
    }
    setSpokenNotice(null);
    setSpoken(false);
    setInput('');
    send(text, spoken);
  }

  async function confirmByHand(confirmationId: string, receipt: Receipt | null) {
    const order = await desk.confirmOrder(confirmationId);
    if (order) orders.hearOrder(order, receipt);
  }
  function sayYes({ id, from, receipt }: LiveBill) {
    if (from === 'hand') return void confirmByHand(id, receipt);
    begin();
    void chat.confirmReceipt(id);
  }

  /** A dish added or changed by hand. The bill from before is worth nothing then. */
  async function edit(change: Promise<boolean>) {
    const id = chatBill(messages, isBusy)?.receipt_id;
    const changed = await change;
    if (changed && id) setEditedId(id);
    return changed;
  }
  const addDish = (dishId: string, replace = false) => edit(desk.addDish(dishId, replace));

  /** After a lost connection the server may have done the work already. Sending again would do it twice. */
  async function retryAfterDrop() {
    const { cart, isNew } = await orders.lookAtServer();
    if (!isNew && !orders.recovered && !(cart && contents(cart) !== cartAtSend)) return void chat.retryLast();
    chat.clearError();
    setDropNote('Genie had already done something when the connection broke, so your message was not sent again. Please look at your cart and orders, then go on.');
  }

  useEffect(() => {
    const startOver = () => {
      if (isBusy) orders.lookAgain();
      chat.startNewChat();
      forgetChatRules();
      rules.forget();
      orders.forget();
      setDropNote(null);
      setSpokenNotice(null);
      setSpoken(false);
      setInput('');
      document.getElementById('chat-prompt')?.focus();
    };
    window.addEventListener(NEW_ORDER_EVENT, startOver);
    return () => window.removeEventListener(NEW_ORDER_EVENT, startOver);
  });

  return {
    desk, orders, rules, chat, voice, turns, bill, gone, onBill, dropNote,
    composer: {
      value: input, spoken, spokenNotice, onSubmit: submit,
      onChange: (text: string) => {
        setInput(text);
        if (text.trim()) return;
        setSpoken(false);
        setSpokenNotice(null);
      },
      onStop: () => {
        void chat.stop();
        orders.lookAgain();
      },
    },
    manual: { open: manualOpen, setOpen: setManualOpen },
    send, sayYes, confirmByHand, addDish, retryAfterDrop,
    changeQty: (dishId: string, quantity: number) => edit(desk.updateQty(dishId, quantity)),
  };
}
