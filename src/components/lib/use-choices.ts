'use client';

import { useEffect, useState } from 'react';
import type { Chips } from '@/app/api/chips/chips';
import type { Choices } from '@/app/api/choices/choices';
import type { Result, SearchInput } from '@/contract';
import { apiFetch } from './api';

const WAIT_MS = 250;

/** Loads facts for the lists of a page, again when the rules of the `person` change. The last answer stays while the next one is on its way. */
function useFacts<T extends object>(address: string | null, person = ''): { facts: T | null; failed: boolean; retry: () => void } {
  const [facts, setFacts] = useState<T | null>(null);
  const [failed, setFailed] = useState(false);
  const [round, setRound] = useState(0);
  useEffect(() => {
    if (!address) return;
    let current = true;
    const timer = setTimeout(() => {
      void apiFetch<T>(address).then((res: Result<T>) => {
        if (!current) return;
        setFailed(!res.ok);
        if (res.ok) setFacts(res);
      });
    }, WAIT_MS);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [address, round, person]);
  return { facts, failed, retry: () => { setFailed(false); setRound((before) => before + 1); } };
}

const query = (input: Record<string, unknown>) => new URLSearchParams(
  Object.entries(input).flatMap(([key, value]) => (value === undefined || value === '' || (Array.isArray(value) && !value.length) ? [] : [[key, String(value)]])),
).toString();

/** Cities, cuisines, diets and allergens of the data, with counts. */
export const useChoices = (input: { city?: string; diet?: string; avoid?: string[] } = {}) => useFacts<Choices>(`/api/choices?${query(input)}`);
/** The chips below the field, and how many dishes the sentence leaves over so far. */
export const useChips = (active: boolean, input: Partial<SearchInput>, person: string) => useFacts<Chips>(active ? `/api/chips?${query(input)}` : null, person);
