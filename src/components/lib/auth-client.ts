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
let signedOutUserId: string | null = null;

export function getSignedOutUserId(): string | null {
  return signedOutUserId;
}

export function markSignedOut(userId: string): void {
  if (typeof window === 'undefined') return;
  signedOutUserId = userId;
  window.dispatchEvent(new Event('twiggy-auth-change'));
}

export function clearSignedOut(): void {
  if (typeof window === 'undefined' || signedOutUserId === null) return;
  signedOutUserId = null;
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
    signedOutUserId = null;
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
