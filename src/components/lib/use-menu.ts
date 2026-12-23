'use client';

import { useCallback, useEffect, useState } from 'react';
import type { Menu, Refusal } from '@/contract';
import { fetchMenu } from './api';

/** The menu of one kitchen, each dish marked for this person. `menu` is null until the right one is there. */
export function useMenu(restaurantId: string | null, load = fetchMenu) {
  const [state, setState] = useState<{ id: string; menu: Menu | null; problem: Refusal | null } | null>(null);
  const [round, setRound] = useState(0);
  useEffect(() => {
    if (!restaurantId) return;
    let current = true;
    void load(restaurantId).then((res) => {
      if (current) setState({ id: restaurantId, menu: res.ok ? res : null, problem: res.ok ? null : res.refusal });
    });
    return () => { current = false; };
  }, [restaurantId, load, round]);
  const own = state?.id === restaurantId ? state : null;
  return { menu: own?.menu ?? null, problem: own?.problem ?? null, reload: useCallback(() => setRound((before) => before + 1), []) };
}
