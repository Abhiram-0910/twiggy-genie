'use client';

import { useChat } from '@ai-sdk/react';
import { DefaultChatTransport } from 'ai';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AskInput, Cart, ChatError, ChatReceipt, ChatRules, ChatStep, GenieMessage, Order, Refusal } from '@/contract';
import { getGuestToken } from './auth-client';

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
};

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
}: UseStreamingChatOptions) {
  const [chatId, setChatId] = useState(() => crypto.randomUUID());
  const [yesBusyReceiptId, setYesBusyReceiptId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [lastSent, setLastSent] = useState<{ text: string; receiptId?: string; spoken?: boolean } | null>(null);

  const callbacksRef = useRef({
    onCartPart,
    onOrderPart,
    onReceiptPart,
    onChatRulesPart,
    onRules,
    onStepPart,
    onConnectionDrop,
    onModelUnavailable,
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
    };
  }, [onCartPart, onOrderPart, onReceiptPart, onChatRulesPart, onRules, onStepPart, onConnectionDrop, onModelUnavailable]);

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
          return { headers, body: { id, message: text, ...body } };
        },
      }),
    [],
  );

  const chat = useChat<GenieMessage>({
    id: chatId,
    transport,
    onData: (part) => {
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

  const hasReceipt = useMemo(
    () => chat.messages.some((m) => m.parts.some((p) => p.type === 'data-receipt')),
    [chat.messages],
  );

  useEffect(() => {
    if (!hasReceipt) return;
    const timer = setInterval(() => setNowMs(Date.now()), 10_000);
    return () => clearInterval(timer);
  }, [hasReceipt]);

  const sendText = useCallback(
    async (text: string, options?: { spoken?: boolean }) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      chat.clearError();
      const spoken = options?.spoken === true ? true : undefined;
      setLastSent({ text: trimmed, ...(spoken && { spoken }) });
      await chat.sendMessage({ text: trimmed }, spoken ? { body: { spoken: true } } : undefined);
    },
    [chat],
  );

  const confirmReceipt = useCallback(
    async (receiptId: string, label = 'Yes') => {
      chat.clearError();
      setYesBusyReceiptId(receiptId);
      setLastSent({ text: label, receiptId });
      await chat.sendMessage({ text: label }, { body: { receipt_id: receiptId } });
    },
    [chat],
  );

  const retryLast = useCallback(async () => {
    if (!lastSent) return;
    chat.clearError();
    if (lastSent.receiptId) {
      setYesBusyReceiptId(lastSent.receiptId);
      await chat.sendMessage({ text: lastSent.text }, { body: { receipt_id: lastSent.receiptId } });
    } else {
      await chat.sendMessage(
        { text: lastSent.text },
        lastSent.spoken ? { body: { spoken: true } } : undefined,
      );
    }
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
