'use client';

import { useCallback, useEffect, useState } from 'react';
import type { Menu, Refusal, Result } from '@/contract';

/** The menu of one kitchen, each dish marked for this person. `menu` is null until the right one is there. Other `rules` load it again. */
export function useMenu(restaurantId: string | null, load: (restaurantId: string) => Promise<Result<Menu>>, rules = '') {
  const [state, setState] = useState<{ id: string; menu: Menu | null; problem: Refusal | null } | null>(null);
  const [round, setRound] = useState(0);
  useEffect(() => {
    if (!restaurantId) return;
    let current = true;
    void load(restaurantId).then((res) => {
      if (current) setState({ id: restaurantId, menu: res.ok ? res : null, problem: res.ok ? null : res.refusal });
    });
    return () => { current = false; };
  }, [restaurantId, load, rules, round]);
  const own = state?.id === restaurantId ? state : null;
  const reload = useCallback(() => {
    setState((before) => (before?.id === restaurantId ? { id: restaurantId, menu: before.menu, problem: null } : null));
    setRound((before) => before + 1);
  }, [restaurantId]);
  return { menu: own?.menu ?? null, problem: own?.problem ?? null, reload };
}
