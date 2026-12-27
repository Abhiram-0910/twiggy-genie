'use client';

import { useCallback, useRef, useState } from 'react';
import type { AskInput, Cart, Order, Preview, PreviewInput, Refusal } from '@/contract';
import { addToCart, fetchCart, placeOrder, previewOrder, updateCartItem } from './api';
import { useFirstLoad } from './use-first-load';

export type PickedDish = { dish_id: string; name: string };
/** The requests stay with the dish until it is in the cart, also over the question whether to replace the cart. */
export type NewDish = PickedDish & { kitchen_requests?: string[] };
type Busy = { what: 'add' | 'change' | 'check' | 'place'; dishId?: string };
type AddOptions = { quantity?: number; replace?: boolean; rules?: AskInput };

const EMPTY: Cart = { restaurant: null, items: [], item_count: 0, total: 0 };

/** The cart of this person, and the bill that was made by hand. Every rule is checked on the server. */
export function useCart(active: boolean) {
  const [cart, setCart] = useState<Cart | null>(null);
  /** The cart could not be loaded. */
  const [problem, setProblem] = useState<Refusal | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  /** The server asks once more before an order above the budget. It carries the only id that orders now. */
  const [second, setSecond] = useState<Refusal | null>(null);
  const [refusal, setRefusal] = useState<Refusal | null>(null);
  /** A dish of another kitchen, which waits for a yes to replace the cart. */
  const [swap, setSwap] = useState<(NewDish & { quantity: number }) | null>(null);
  const [busy, setBusy] = useState<Busy | null>(null);

  /** Counts the news of the cart, so that a slow answer never puts an older cart over a newer one. */
  const news = useRef(0);
  const hear = useCallback((next: Cart) => {
    news.current += 1;
    setCart(next);
    setProblem(null);
  }, []);
  const load = useCallback(async () => {
    setProblem(null);
    const mine = ++news.current;
    const res = await fetchCart();
    if (mine !== news.current) return res.ok ? res : null;
    if (res.ok) hear(res);
    else setProblem(res.refusal);
    return res.ok ? res : null;
  }, [hear]);
  useFirstLoad(active, load);

  const withdraw = useCallback(() => {
    setPreview(null);
    setSecond(null);
  }, []);
  const dismiss = useCallback(() => {
    setRefusal(null);
    setSwap(null);
  }, []);

  /** Runs one call to the server. The bill from before ends with it, whatever the answer is. */
  async function run<T extends object>(what: Busy, call: () => Promise<({ ok: true } & T) | { ok: false; refusal: Refusal }>) {
    setBusy(what);
    dismiss();
    const res = await call();
    setBusy(null);
    if (!res.ok && res.refusal.code !== 'SECOND_CONFIRMATION_NEEDED') setRefusal(res.refusal);
    // No answer: the change may have been made, or is still on its way.
    if (!res.ok && res.refusal.code === 'TEMPORARY_ERROR' && (what.what === 'add' || what.what === 'change')) for (const ms of [0, 5_000]) setTimeout(() => void load(), ms);
    return res;
  }

  async function add(dish: NewDish, { quantity = 1, replace = false, rules }: AddOptions = {}) {
    withdraw();
    const res = await run<Cart>({ what: 'add', dishId: dish.dish_id }, () => addToCart({ dish_id: dish.dish_id, quantity, replace_cart: replace, ...rules, ...(dish.kitchen_requests?.length && { kitchen_requests: dish.kitchen_requests }) }));
    if (res.ok) hear(res);
    // After a yes to replacing it only an open group can still be in the way, and the server says so.
    else if (res.refusal.code === 'OTHER_RESTAURANT_IN_CART' && !replace) setSwap({ ...dish, quantity });
    return res;
  }

  async function change(dishId: string, quantity: number) {
    withdraw();
    const res = await run<Cart>({ what: 'change', dishId }, () => updateCartItem({ dish_id: dishId, quantity }));
    if (res.ok) hear(res);
    return res;
  }

  /** Asks for a new bill. */
  async function check(input: Partial<PreviewInput>) {
    setSecond(null);
    const res = await run<Preview>({ what: 'check' }, () => previewOrder(input));
    setPreview(res.ok ? res : null);
    return res;
  }

  /** `lost`: no answer came, so the order may have gone through. */
  async function confirm(confirmationId: string): Promise<Order | 'lost' | null> {
    const res = await run<Order>({ what: 'place' }, () => placeOrder(confirmationId));
    if (res.ok) {
      withdraw();
      hear(EMPTY);
      return res;
    }
    if (res.refusal.code === 'SECOND_CONFIRMATION_NEEDED') setSecond(res.refusal);
    else withdraw();
    return res.refusal.code === 'TEMPORARY_ERROR' ? 'lost' : null;
  }

  return { cart, problem, preview, second, refusal, swap, busy, hear, load, withdraw, dismiss, add, change, check, confirm };
}

export type CartDesk = ReturnType<typeof useCart>;
