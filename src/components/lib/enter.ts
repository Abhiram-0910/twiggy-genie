import type { City, Refusal } from '@/contract';
import { createGuestToken } from './api';
import { setGuestToken } from './auth-client';
import { savePendingPrompt } from './pending-prompt';

/** Until somebody says more: every diet, nothing to avoid, no own budget. */
export const FIRST_RULES = { diet: 'nonveg' as const, allergens: [], budget: null };

/** A guest needs only a city. The sentence waits until the page knows its guest. Returns what went wrong. */
export async function enterAsGuest(city: City, text = '', spoken = false): Promise<Refusal | null> {
  const res = await createGuestToken({ ...FIRST_RULES, city });
  if (!res.ok) return res.refusal as Refusal;
  if (text.trim()) savePendingPrompt(text.trim(), spoken);
  setGuestToken(res.token);
  return null;
}
