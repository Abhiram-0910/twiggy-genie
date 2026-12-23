'use client';

import { useSyncExternalStore } from 'react';
import { getGuestToken } from './auth-client';

function subscribe(onChange: () => void) {
  window.addEventListener('twiggy-auth-change', onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener('twiggy-auth-change', onChange);
    window.removeEventListener('storage', onChange);
  };
}

/** True while this browser holds a guest token. On the server nobody is a guest yet. */
export const useHasGuest = () => useSyncExternalStore(subscribe, () => Boolean(getGuestToken()), () => false);
