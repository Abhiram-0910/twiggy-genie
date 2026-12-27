'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { type AskedFor, type AskInput, type Cart, type ChatRules, MAX_MESSAGE_CHARS, type Profile, type Receipt } from '@/contract';
import { MAX_HEARD_CHARS } from '@/voice/input';
import { freedBy, mergeAsked, readAsk, withoutFreed } from '@/domain/guard';
import { hasAccount, type Identity } from './identity';
import { takePendingPrompt } from './pending-prompt';
import { readTurns } from './read-turns';
import { askOf, hasWords } from './rule-rows';
import { billInTill, chatBill, isFriendLine, type LiveBill } from './till-state';
import { useAccount } from './use-account';
import { useCart } from './use-cart';
import { useChatOrders } from './use-chat-orders';
import { useChips } from './use-choices';
import { useHand } from './use-hand';
import { useHistory } from './use-history';
import { useHostGroup } from './use-host-group';
import { CHOSEN } from '@/agent/language-wish';
import { spokenIn } from '@/voice/sentences';
import { shownLine } from '@/voice/shown';
import type { Sentence } from '@/components/words';
import { useLanguage, useWords } from './use-language';
import { languageNamed, type Say, type SpokenMessage, useLiveVoice } from './use-live-voice';
import { type SpokenWith, useStreamingChat } from './use-streaming-chat';

export type Draft = {
  text: string;
  spoken: boolean;
  set: (text: string, spoken?: boolean, handed?: boolean) => void;
  read: () => { text: string; spoken: boolean; handed: boolean };
  queued: boolean;
  queue: (pending?: boolean) => void;
  queuedRef: { current: boolean };
  /** The microphone was pressed while the guest account was being made. */
  talkRef: { current: boolean };
  talkLater: (wanted: boolean) => void;
};
/** Numbers that the server defines. They come from the server part of the layout, so no page holds a second copy. */
export type Limits = { askAgainAbove: number; billMinutes: number };

/** Only the host's own lines: friends change theirs at any time, and that is nothing Genie did. */
const contents = (cart: Cart | null) => (cart?.items ?? []).filter(({ name }) => !isFriendLine(name)).map(({ dish_id, quantity }) => `${dish_id}:${quantity}`).join();

/** Everything behind the pages: the person, the cart, the group, the talk with Genie, the bill and the orders. */
export function useDesk(identity: Identity, limits: Limits, draft: Draft) {
  const active = hasAccount(identity);
  const account = useAccount(active);
  const answers = useLanguage(active);
  const t = useWords();
  const cart = useCart(active);
  const { load: loadCart, hear: hearCart, withdraw, dismiss } = cart;
  const group = useHostGroup(active, loadCart);
  const { load: loadGroup } = group;
  const history = useHistory(active);
  const { load: loadHistory } = history;
  const { loadSuggestions } = account;

  const [fromGenie, setFromGenie] = useState<ChatRules | null>(null);
  /** Diet and foods named in this talk. They go with every dish that is added by hand. */
  const [asked, setAsked] = useState<AskedFor | null>(null);
  const hearAsk = useCallback((ask: AskInput) => setAsked((before) => mergeAsked(before, readAsk(ask))), []);
  const [cartAtSend, setCartAtSend] = useState('');
  const [dropNote, setDropNote] = useState<Sentence | null>(null);
  const billRef = useRef<Receipt | null>(null);
  const pendingTaken = useRef(false);
  /** Counts what the user sent, and which of it is being tried again right now. */
  const sends = useRef(0);
  const retrying = useRef(-1);

  const onNewOrder = useCallback(() => {
    setFromGenie(null); // limits end with the order, foods hold for the whole talk
    dismiss(); // also the notice about an order that got lost and is found now
    void loadSuggestions();
    void loadGroup();
    void loadHistory();
  }, [dismiss, loadSuggestions, loadGroup, loadHistory]);
  const orders = useChatOrders({ billRef, syncCart: loadCart, onNewOrder });
  const { beginMessage, knowOlder } = orders;
  const older = useRef(true);
  useEffect(() => {
    if (!older.current || !history.orders) return;
    older.current = false;
    knowOlder(history.orders);
  }, [history.orders, knowOlder]);

  const byGenie = useRef<(profile: Profile) => void>(() => undefined);
  const toRead = useRef<Say | null>(null);
  const chat = useStreamingChat({
    onSay: (say) => { toRead.current = say; },
    onLanguage: answers.hear,
    onProfile: (profile) => byGenie.current(profile),
    onCartPart: (next) => {
      hearCart(next);
      withdraw();
      if (next.asked_for) setAsked((before) => mergeAsked(before, next.asked_for ?? null));
      if (group.group || !next.items.length) void loadGroup();
    },
    onReceiptPart: withdraw,
    onOrderPart: (order) => orders.hearOrder(order),
    onChatRulesPart: setFromGenie,
    onRules: hearAsk,
    onConnectionDrop: orders.lookAgain,
    onModelUnavailable: () => undefined,
  });
  const { sendText, messages, isBusy } = chat;
  const chatReceiptId = chatBill(messages, isBusy)?.receipt_id ?? null;
  const [editedId, setEditedId] = useState<string | null>(null);
  const { bill, gone } = billInTill({ messages, isBusy, nowMs: chat.nowMs, preview: cart.preview, cart: cart.cart, editedId });
  useEffect(() => {
    billRef.current = bill?.receipt ?? null;
  });
  const hand = useHand({
    t, cart, asked, limits: fromGenie?.limits ?? {}, bill, chatReceiptId, onEdited: setEditedId, onCart: () => { if (group.group) void loadGroup(); }, onPlaced: orders.hearOrder, onLost: orders.lookAgain,
  });
  const { forget: forgetHand } = hand;
  const turns = useMemo(() => readTurns(messages), [messages]);

  /** Every new message goes through here. A retry does not, so the mark stays at the cart of the first try. */
  const begin = useCallback(() => {
    sends.current += 1;
    setCartAtSend(contents(cart.cart));
    setDropNote(null);
    forgetHand();
    beginMessage();
  }, [cart.cart, beginMessage, forgetHand]);
  /** What each spoken message looks like for the eyes, also further up in the talk. */
  const [shownFor, setShownFor] = useState<Record<string, string>>({});
  /** The newest spoken message, for "What I heard". `shown`: the same sentence in the language that was spoken, only for the eyes. */
  const [lastHeard, setLastHeard] = useState<{ understood: string; heard: string; shown: string } | null>(null);
  const sendSpoken = useCallback((text: string, onScreen: string | null, spoken?: SpokenWith, shown = text) => {
    begin();
    setLastHeard(spoken?.heard !== undefined ? { understood: text, heard: spoken.heard, shown } : null);
    if (shown !== text) setShownFor((before) => ({ ...before, [text]: shown }));
    return sendText(text, onScreen, spoken);
  }, [begin, sendText]);

  /** One message at a time: the server refuses a second one while the first is answered. */
  const onScreen = bill?.from === 'chat' ? bill.id : null;
  const now = { onScreen, isBusy, sendSpoken, lookAtServer: orders.lookAtServer, language: answers.language };
  const free = useRef(now);
  useEffect(() => { free.current = now; });
  const ask = useCallback(async ({ understood, heard, shown, language }: SpokenMessage, wanted: () => boolean, sees: boolean) => {
    // Before the wait: an answer that is still on its way may bring another bill, and he has not said yes to that one.
    const seen = sees ? free.current.onScreen : null;
    while (free.current.isBusy) await new Promise((resolve) => setTimeout(resolve, 150));
    if (!wanted()) return 'unsent' as const;
    toRead.current = null;
    const text = understood.trim().slice(0, MAX_MESSAGE_CHARS);
    await free.current.sendSpoken(text, seen, { spoken: true, live: true, heard: heard.slice(0, MAX_HEARD_CHARS), language: languageNamed(language) }, shownLine({ shown, understood: text, heard }));
    if (toRead.current) return toRead.current;
    // The answer got lost on its way. What the server knows is said, and the sentence is never sent a second time.
    const { isNew } = await free.current.lookAtServer();
    return isNew ? { text: spokenIn(CHOSEN[free.current.language] ?? languageNamed(language) ?? 'English').lost_ordered } : null;
  }, []);
  const voice = useLiveVoice({ active, chatId: chat.chatId, language: CHOSEN[answers.language], ask });
  const { hush } = voice;

  const send = useCallback((text: string, spoken = false, heard?: string) => {
    hush();
    void sendSpoken(text, onScreen, spoken ? { spoken: true, ...(heard && { heard }) } : undefined);
  }, [hush, sendSpoken, onScreen]);

  useEffect(() => {
    if (pendingTaken.current || !active) return;
    // A render before the timer fires clears it, so the text is taken only at the moment it is sent.
    const timer = setTimeout(() => {
      pendingTaken.current = true;
      const pending = takePendingPrompt();
      if (pending) send(pending.text, pending.spoken);
    }, 0);
    return () => clearTimeout(timer);
  }, [active, send]);

  function sayYes({ id, from, receipt }: LiveBill) {
    hush();
    if (from === 'hand') return void hand.yes(cart.second?.confirmation_id ?? id, receipt);
    begin();
    void chat.confirmReceipt(id);
  }

  /** After a lost connection the server may have done the work already. Sending again would do it twice. */
  async function retry() {
    const mine = sends.current;
    if (retrying.current === mine) return; // a second click while the first one still looks
    retrying.current = mine;
    const { cart: now, isNew } = await orders.lookAtServer();
    if (sends.current !== mine) return; // the user has sent something newer, so the old message is over
    retrying.current = -1;
    if (!isNew && !orders.recovered && !(now && contents(now) !== cartAtSend)) return void chat.retryLast();
    chat.clearError();
    setDropNote('I had already done something when the answer broke off, so your message was not sent again. Look at the bill and your orders, then go on.');
  }

  // Chips that are already in the sentence count too, so the others say what is left after them.
  const [offered, setOffered] = useState<Parameters<typeof useChips>[1]>({});
  const wish = { ...offered, ...askOf(draft.text) };
  const chips = useChips(active && messages.length < 2, wish, JSON.stringify(account.profile));
  const pressed = Object.assign({}, ...(chips.facts?.chips ?? []).filter(({ say }) => hasWords(draft.text, say)).map(({ rule }) => rule)) as typeof offered;
  if (JSON.stringify(pressed) !== JSON.stringify(offered)) setOffered(pressed);

  /** Other rules, another bill: the one that is open was checked with the old ones. */
  const { hear: hearProfile } = account;
  const rulesChanged = useCallback((profile: Profile) => {
    hearProfile(profile);
    setFromGenie(null);
    withdraw();
    if (chatReceiptId) setEditedId(chatReceiptId);
    void loadCart();
  }, [hearProfile, withdraw, chatReceiptId, loadCart]);

  /** Counts the changes that Genie made, so that an open profile page starts again from the new values. */
  const [profileVersion, setProfileVersion] = useState(0);
  useEffect(() => {
    byGenie.current = (profile) => {
      const old = account.profile;
      if (old) setAsked((before) => withoutFreed(before, freedBy(old, profile)));
      rulesChanged(profile);
      setProfileVersion((before) => before + 1);
    };
  });

  /** The server goes on with its answer, so what it still does must reach the page. */
  const stop = () => {
    void chat.stop();
    orders.lookAgain();
  };
  const startOver = useCallback(() => {
    sends.current += 1;
    if (isBusy) orders.lookAgain();
    chat.startNewChat();
    setFromGenie(null);
    setAsked(null);
    setDropNote(null);
    forgetHand();
    orders.forget();
    draft.set('');
    hush();
    setLastHeard(null);
    setShownFor({});
  }, [isBusy, orders, chat, forgetHand, draft, hush]);

  return {
    identity, limits, draft, answers, account, cart, group, orders, history, chips, chat, turns, bill, gone, hand, fromGenie, dropNote,
    asked: mergeAsked(asked, cart.cart?.asked_for ?? null), voice, lastHeard, shownFor, send, sayYes, retry, stop, startOver, rulesChanged, profileVersion,
  };
}
export type Desk = ReturnType<typeof useDesk>;
