import { MAX_MESSAGE_CHARS } from '@/contract';

/** A wish travels after the #, like the key of a group: it may name an allergy, and that part of an address reaches no server and no log. */
export const wishLink = (text: string) => `/order#wish=${encodeURIComponent(text.trim())}`;

/** The wish of such an address, or null. A longer one is left out whole: cut off, it could lose the food to avoid at its end. */
export function readWish(hash: string): string | null {
  const wish = new URLSearchParams(hash.replace(/^#/, '')).get('wish')?.trim() ?? '';
  return wish && wish.length <= MAX_MESSAGE_CHARS ? wish : null;
}
