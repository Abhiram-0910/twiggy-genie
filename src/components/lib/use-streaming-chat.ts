'use client';

import { useChat } from '@ai-sdk/react';
import { DefaultChatTransport } from 'ai';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AskInput, Cart, ChatError, ChatReceipt, ChatRules, ChatStep, GenieMessage, Order, Refusal, Profile } from '@/contract';
import type { Language } from '@/agent/language';
import type { AnswerLanguage } from '@/contract/policy';
import { getGuestToken } from './auth-client';
import type { Say } from './use-live-voice';

type UseStreamingChatOptions = {
  onCartPart: (cart: Cart) => void;
  onOrderPart: (order: Order) => void;
  onReceiptPart: (receipt: ChatReceipt) => void;
  onChatRulesPart?: (rules: ChatRules) => void;
  /** Diet and foods that the server used in a step, so the buttons of the page can use them too. */
  onRules: (rules: AskInput) => void;
  onStepPart?: (step: ChatStep) => void;
  onConnectionDrop: () => void;
  onModelUnavailable: () => void;
  /** Only for a message of the live voice: what it reads aloud. */
  onSay?: (say: Say) => void;
  /** "Reply in Telugu": the server has stored it. */
  onLanguage?: (language: AnswerLanguage) => void;
  /** "Change my city": the server has stored it. */
  onProfile?: (profile: Profile) => void;
};

/** What goes along with the words of a spoken message. */
export type SpokenWith = { spoken?: true; heard?: string; live?: true; language?: Language };
/** The server ends an answer after 45 seconds. A longer silence means that the answer was lost on its way. */
const ANSWER_MS = 65_000;

export function parseHttpRefusal(error: Error | undefined): Refusal | null {
  if (!error?.message) return null;
  try {
    const parsed = JSON.parse(error.message) as { ok?: boolean; refusal?: Refusal };
    if (parsed && parsed.ok === false && parsed.refusal?.code && parsed.refusal?.message) {
      return parsed.refusal;
    }
  } catch {
    // Not a JSON refusal body.
  }
  return null;
}

export function useStreamingChat({
  onCartPart,
  onOrderPart,
  onReceiptPart,
  onChatRulesPart,
  onRules,
  onStepPart,
  onConnectionDrop,
  onModelUnavailable,
  onSay,
  onLanguage,
  onProfile,
}: UseStreamingChatOptions) {
  const [chatId, setChatId] = useState(() => crypto.randomUUID());
  const [yesBusyReceiptId, setYesBusyReceiptId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [lastSent, setLastSent] = useState<{ text: string; body: Record<string, unknown>; receiptId?: string } | null>(null);

  const callbacksRef = useRef({
    onCartPart,
    onOrderPart,
    onReceiptPart,
    onChatRulesPart,
    onRules,
    onStepPart,
    onConnectionDrop,
    onModelUnavailable,
    onSay,
    onLanguage,
    onProfile,
  });
  useEffect(() => {
    callbacksRef.current = {
      onCartPart,
      onOrderPart,
      onReceiptPart,
      onChatRulesPart,
      onRules,
      onStepPart,
      onConnectionDrop,
      onModelUnavailable,
      onSay,
      onLanguage,
      onProfile,
    };
  }, [onCartPart, onOrderPart, onReceiptPart, onChatRulesPart, onRules, onStepPart, onConnectionDrop, onModelUnavailable, onSay, onLanguage, onProfile]);

  const transport = useMemo(
    () =>
      new DefaultChatTransport<GenieMessage>({
        api: '/api/chat',
        credentials: 'include',
        headers: (): Record<string, string> => {
          const token = getGuestToken();
          return token ? { authorization: `Bearer ${token}` } : {};
        },
        prepareSendMessagesRequest: ({ id, messages, headers, body }) => {
          const last = messages.at(-1);
          const text = last?.parts.find((part) => part.type === 'text')?.text ?? '';
          // With the number the server knows a request that the browser itself has sent a second time after the connection broke.
          return { headers: { ...headers, 'x-request-id': crypto.randomUUID() }, body: { id, message: text, ...body } };
        },
        fetch: (input, init) => {
          // By hand: Safari before 17.4 cannot join two signals.
          const both = new AbortController();
          const stop = () => both.abort();
          if (init?.signal?.aborted) stop();
          init?.signal?.addEventListener('abort', stop);
          // Not a stop by the user: the page then looks what the server has done, and says it. Without effect once the answer has ended.
          setTimeout(() => both.abort(new Error('no answer in time')), ANSWER_MS);
          return fetch(input, { ...init, signal: both.signal });
        },
      }),
    [],
  );

  const chat = useChat<GenieMessage>({
    id: chatId,
    transport,
    onData: (part) => {
      if ((part.type as string) === 'data-language') return callbacksRef.current.onLanguage?.(part.data as unknown as AnswerLanguage);
      if ((part.type as string) === 'data-profile') return callbacksRef.current.onProfile?.(part.data as unknown as Profile);
      // Not one of the parts of the contract: the live voice alone gets it.
      if ((part.type as string) === 'data-say') return callbacksRef.current.onSay?.(part.data as unknown as Say);
      if (part.type === 'data-rules') {
        const rules = part.data as ChatRules;
        callbacksRef.current.onChatRulesPart?.(rules);
        if (rules.asked_for) {
          callbacksRef.current.onRules({
            ...(rules.asked_for.diet && { diet: rules.asked_for.diet }),
            ...(rules.asked_for.allergens.length + rules.asked_for.unlabelled_allergies.length > 0 && {
              exclude_allergens: [...rules.asked_for.allergens, ...rules.asked_for.unlabelled_allergies],
            }),
          });
        }
      } else if (part.type === 'data-cart') {
        callbacksRef.current.onCartPart(part.data as Cart);
      } else if (part.type === 'data-order') {
        callbacksRef.current.onOrderPart(part.data as Order);
      } else if (part.type === 'data-receipt') {
        callbacksRef.current.onReceiptPart(part.data as ChatReceipt);
      } else if (part.type === 'data-step') {
        const step = part.data as ChatStep;
        callbacksRef.current.onStepPart?.(step);
        const { diet, exclude_allergens } = step.args as AskInput;
        const foods = Array.isArray(exclude_allergens) ? exclude_allergens : undefined;
        if (diet || foods?.length) callbacksRef.current.onRules({ diet, exclude_allergens: foods });
      } else if (part.type === 'data-error') {
        const err = part.data as ChatError;
        if (err.code === 'MODEL_UNAVAILABLE' || err.code === 'DAILY_LIMIT') {
          callbacksRef.current.onModelUnavailable();
        }
      }
    },
    onError: (err) => {
      setYesBusyReceiptId(null);
      if (!parseHttpRefusal(err)) {
        callbacksRef.current.onConnectionDrop();
      }
    },
    onFinish: () => {
      setYesBusyReceiptId(null);
    },
  });

  const isBusy = chat.status === 'submitted' || chat.status === 'streaming';

  // A bill ends by the clock.
  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 10_000);
    return () => clearInterval(timer);
  }, []);

  const sendText = useCallback(
    async (text: string, onScreen: string | null, spoken?: SpokenWith) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      chat.clearError();
      const body = { on_screen: onScreen, ...spoken };
      setLastSent({ text: trimmed, body });
      await chat.sendMessage({ text: trimmed }, { body });
    },
    [chat],
  );

  const confirmReceipt = useCallback(
    async (receiptId: string, label = 'Yes') => {
      chat.clearError();
      setYesBusyReceiptId(receiptId);
      const body = { receipt_id: receiptId, on_screen: receiptId };
      setLastSent({ text: label, body, receiptId });
      await chat.sendMessage({ text: label }, { body });
    },
    [chat],
  );

  /** The same message, with the bill that he saw when he sent it. So it is never the yes to a question that came after it. */
  const retryLast = useCallback(async () => {
    if (!lastSent) return;
    chat.clearError();
    if (lastSent.receiptId) setYesBusyReceiptId(lastSent.receiptId);
    // Nobody reads the second try aloud, so a bare yes in it orders nothing. "Place the order" does.
    await chat.sendMessage({ text: lastSent.text }, { body: { ...lastSent.body, live: undefined } });
  }, [chat, lastSent]);

  const startNewChat = useCallback(() => {
    chat.clearError();
    chat.setMessages([]);
    setLastSent(null);
    setYesBusyReceiptId(null);
    setChatId(crypto.randomUUID());
  }, [chat]);

  const parsedHttpError = useMemo(() => parseHttpRefusal(chat.error), [chat.error]);

  return {
    chatId,
    messages: chat.messages,
    status: chat.status,
    isBusy,
    error: chat.error,
    parsedHttpError,
    yesBusyReceiptId: isBusy ? yesBusyReceiptId : null,
    nowMs,
    canRetryHttp: Boolean(lastSent) && !parsedHttpError,
    sendText,
    confirmReceipt,
    retryLast,
    stop: chat.stop,
    clearError: chat.clearError,
    startNewChat,
  };
}
