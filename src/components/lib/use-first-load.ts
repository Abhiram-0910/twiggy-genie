import { useEffect } from 'react';

/** Loads once as soon as we know who is there. The timer drops the second call that React makes in development. */
export function useFirstLoad(active: boolean, load: () => unknown) {
  useEffect(() => {
    if (!active) return;
    const timer = setTimeout(() => void load(), 0);
    return () => clearTimeout(timer);
  }, [active, load]);
}
