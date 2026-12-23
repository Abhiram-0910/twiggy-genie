'use client';

import { useEffect, useState } from 'react';
import { fetchMenu } from '@/components/lib/api';
import type { Desk } from '@/components/lib/use-desk';
import type { LiveBill } from '@/components/lib/till-state';
import type { Menu } from '@/contract';
import type { ShownDish } from './DishCard';

const MOST = 12;
/** Fewer cards than this leave the stage empty, so the kitchen of the bill shows what else it may cook for this person. */
const FEW = 4;

/** The cards on the stage: what the last search found, or else the kitchen of the cart. The dish on the bill stands first. */
export function useShownDishes({ turns, cart }: Desk, bill: LiveBill | null): { dishes: ShownDish[]; onBill: Set<string> } {
  const kitchen = bill?.receipt.restaurant ?? cart.cart?.restaurant ?? null;
  const items = bill?.receipt.items ?? cart.cart?.items ?? [];
  const found = turns.flatMap(({ answer }) => answer?.searches ?? []).findLast(({ result }) => result.restaurants.length > 0)?.result;
  const rows = (found?.restaurants ?? []).flatMap((row) => row.dishes.map((dish) => ({ ...dish, place: row.name, rating: row.rating })));
  // As on the server: rating, then time, then price.
  rows.sort((a, b) => b.rating - a.rating || a.eta_minutes - b.eta_minutes || a.price - b.price || a.dish_id.localeCompare(b.dish_id));
  const fromSearch = !kitchen || found?.restaurants.some((row) => row.restaurant_id === kitchen.restaurant_id) ? rows : [];
  const kitchenId = kitchen && fromSearch.length < FEW ? kitchen.restaurant_id : null;
  const [menu, setMenu] = useState<Menu | null>(null);
  useEffect(() => {
    if (!kitchenId) return;
    let current = true;
    void fetchMenu(kitchenId).then((res) => { if (current && res.ok) setMenu(res); });
    return () => { current = false; };
  }, [kitchenId]);

  const onBill = new Set(items.map(({ dish_id }) => dish_id));
  const first = <T extends { dish_id: string }>(rows: T[]) => [...rows].sort((a, b) => Number(onBill.has(b.dish_id)) - Number(onBill.has(a.dish_id))).slice(0, MOST);
  const own = menu?.restaurant.restaurant_id === kitchenId ? menu : null;
  const seen = new Set(fromSearch.map(({ dish_id }) => dish_id));
  const more = (own?.dishes ?? []).filter(({ allowed, dish_id }) => allowed && !seen.has(dish_id)).map((dish) => ({ ...dish, place: own!.restaurant.name }));
  return { onBill, dishes: first([...fromSearch, ...more]) };
}
