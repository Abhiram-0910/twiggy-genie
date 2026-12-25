'use client';

import { createAuthClient } from 'better-auth/react';
import { timedFetch } from './timed-fetch';

export const authClient = createAuthClient({
  fetchOptions: {
    customFetchImpl: async (input, init) => {
      const res = await timedFetch(input, init);
      if ('response' in res) return res.response;
      throw res.error;
    },
  },
});

const GUEST_TOKEN_KEY = 'twiggy_guest_token';
/** The login that ended here, not the person: the same person may come back with a new one, also in another tab. */
let endedSessionId: string | null = null;

export function getEndedSessionId(): string | null {
  return endedSessionId;
}

export function markSignedOut(sessionId: string): void {
  if (typeof window === 'undefined') return;
  endedSessionId = sessionId;
  window.dispatchEvent(new Event('twiggy-auth-change'));
}

export function getGuestToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(GUEST_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setGuestToken(token: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(GUEST_TOKEN_KEY, token);
    window.dispatchEvent(new Event('twiggy-auth-change'));
  } catch {
    // Ignore storage quota errors in restricted browsing modes.
  }
}

export function clearGuestToken(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(GUEST_TOKEN_KEY);
    window.dispatchEvent(new Event('twiggy-auth-change'));
  } catch {
    // Ignore storage errors.
  }
}
