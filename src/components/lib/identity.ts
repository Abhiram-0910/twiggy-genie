'use client';

import { useSyncExternalStore } from 'react';
import { authClient, getEndedSessionId, getGuestToken } from './auth-client';

export type Identity = {
  /** Changes with the person, so that everything loaded for one person ends with them. */
  key: string;
  kind: 'loading' | 'offline' | 'nobody' | 'guest' | 'user';
  email?: string;
  name?: string;
  /** The login itself. A new login of the same person has another one. */
  sessionId?: string;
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
  const ended = useSyncExternalStore(subscribe, getEndedSessionId, () => null);
  const session = authClient.useSession();
  if (guest) return { key: `guest-${guest.slice(-8)}`, kind: 'guest' };
  const login = session.data;
  if (login && login.session.id !== ended) return { key: login.user.id, kind: 'user', email: login.user.email, name: login.user.name, sessionId: login.session.id };
  return { key: 'nobody', kind: session.isPending ? 'loading' : session.error ? 'offline' : 'nobody' };
}
export const hasAccount = ({ kind }: Identity) => kind === 'guest' || kind === 'user';
