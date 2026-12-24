'use client';

import { useEffect, useSyncExternalStore } from 'react';
import { authClient, clearSignedOut, getGuestToken, getSignedOutUserId } from './auth-client';

export type Identity = {
  /** Changes with the person, so that everything loaded for one person ends with them. */
  key: string;
  kind: 'loading' | 'offline' | 'nobody' | 'guest' | 'user';
  email?: string;
  name?: string;
};

function subscribe(onChange: () => void) {
  window.addEventListener('twiggy-auth-change', onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener('twiggy-auth-change', onChange);
    window.removeEventListener('storage', onChange);
  };
}

/** Who uses this browser: a guest with a token, a person with a login, or nobody yet. */
export function useIdentity(): Identity {
  const guest = useSyncExternalStore(subscribe, getGuestToken, () => null);
  const signedOut = useSyncExternalStore(subscribe, getSignedOutUserId, () => null);
  const session = authClient.useSession();
  const isOver = !session.isPending && !session.error && !session.data;
  // The logout has arrived. The same person may log in again, also in another tab.
  useEffect(() => { if (isOver) clearSignedOut(); }, [isOver, signedOut]);
  if (guest) return { key: `guest-${guest.slice(-8)}`, kind: 'guest' };
  const user = session.data?.user;
  if (user && user.id !== signedOut) return { key: user.id, kind: 'user', email: user.email, name: user.name };
  return { key: 'nobody', kind: session.isPending ? 'loading' : session.error ? 'offline' : 'nobody' };
}
export const hasAccount = ({ kind }: Identity) => kind === 'guest' || kind === 'user';
