'use client';

import { useEffect, useMemo, useState } from 'react';
import { searchRestaurants } from '@/components/lib/api';
import type { Refusal, SearchInput, SearchResult } from '@/contract';
import { stepsOf } from './steps';

export type Filters = Pick<SearchInput, 'query' | 'cuisine' | 'max_price' | 'min_rating' | 'max_eta_minutes'> & { veg_only?: true; open_only?: true };
const ALL = 20;
const TYPING_MS = 250;

/** Every kitchen of the city, searched by the server with the rules of this person. Closed ones are listed too. */
export function useBrowse(active: boolean, filters: Filters) {
  const [first, setFirst] = useState<SearchResult | null>(null);
  const [result, setResult] = useState<SearchResult | null>(null);
  const [problem, setProblem] = useState<Refusal | null>(null);
  const [round, setRound] = useState(0);
  const key = JSON.stringify(filters);
  useEffect(() => {
    if (!active) return;
    let current = true;
    const input = JSON.parse(key) as Filters;
    const timer = setTimeout(() => {
      void searchRestaurants({ open_only: false, limit: ALL, ...input }).then((res) => {
        if (!current) return;
        setProblem(res.ok ? null : res.refusal);
        if (!res.ok) return;
        setResult(res);
        if (key === '{}') setFirst(res);
      });
    }, input.query ? TYPING_MS : 0);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [active, key, round]);

  // The limits to choose from come from what the city has, not from a list in the code.
  const limits = useMemo(() => {
    const kitchens = first?.restaurants ?? [];
    const dishes = kitchens.flatMap((row) => row.dishes);
    return {
      price: stepsOf(dishes.map(({ price }) => price), 100),
      rating: stepsOf(kitchens.map(({ rating }) => rating), 0.5),
      time: stepsOf(dishes.map((dish) => dish.eta_minutes), 10),
    };
  }, [first]);
  return { result, limits, problem, retry: () => setRound((before) => before + 1) };
}
