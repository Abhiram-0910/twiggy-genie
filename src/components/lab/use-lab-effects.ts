'use client';

import { useEffect } from 'react';
import { toast } from '@/components/ui/toast';
import type { LabView } from './use-lab-view';

const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const bring = (selector: string) => document.querySelector(selector)?.scrollIntoView({ block: 'start', behavior: still() ? 'auto' : 'smooth' });

/** In one column the page goes to a new bill, beside the text to the top of both. A question or a new message comes first. */
export function useBillInView({ bill, order, newest, busy }: LabView, onChat: boolean, direction: string) {
  const asking = Boolean(newest?.answer?.questions.length);
  const billId = bill?.id ?? order?.order_id;
  const newestId = newest?.id;
  useEffect(() => {
    if (onChat && newestId) bring('[data-newest]');
  }, [onChat, newestId]);
  useEffect(() => {
    if (onChat && billId && !asking) bring(window.matchMedia('(max-width: 1023px)').matches ? '[data-bill]' : '[data-newest]');
  }, [onChat, billId, asking, busy, direction]);
}

/** A dish or a change that the rules refuse. The reason comes from the server. */
export function useRefusalToast({ desk, addDish }: LabView) {
  const { refusal, pendingDishId, dismissRefusal, cart } = desk;
  const kitchen = cart?.restaurant?.name;
  useEffect(() => {
    if (!refusal) return;
    const other = refusal.code === 'OTHER_RESTAURANT_IN_CART' && pendingDishId;
    toast.error(other ? 'Your bill is from another kitchen' : 'That was not possible', {
      // This one refusal is worded for Genie on the server, so the page says it in its own words.
      description: other ? `It holds dishes from ${kitchen}. One order comes from one kitchen.` : refusal.message,
      duration: other ? Infinity : 8000,
      action: other ? { label: 'Start fresh here', onClick: () => addDish(pendingDishId, true) } : undefined,
      cancel: other ? { label: 'Keep it', onClick: () => {} } : undefined,
    });
    dismissRefusal();
  }, [refusal, pendingDishId, dismissRefusal, addDish, kitchen]);
}
