'use client';

import { useEffect, useState } from 'react';
import type { SearchResult } from '@/contract';

const LONGEST_MS = 2600;
const stepMs = (steps: number) => Math.min(420, LONGEST_MS / Math.max(steps, 1));

/** Walks through the real counts of a search, one rule after another, at most three seconds. `hurry` ends it at once. */
export function useCount(counts: SearchResult['counts'], hurry: boolean) {
  const last = counts.length - 1;
  const [step, setStep] = useState(0);
  const shown = hurry ? last : Math.min(step, last);
  useEffect(() => {
    if (shown >= last) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timer = setTimeout(() => setStep(still ? last : shown + 1), still ? 0 : stepMs(last));
    return () => clearTimeout(timer);
  }, [shown, last]);
  return { step: shown, done: shown >= last };
}
