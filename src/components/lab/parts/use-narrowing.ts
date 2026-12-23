'use client';

import { useEffect, useState } from 'react';
import type { SearchResult } from '@/contract';
import { ruleWords } from '@/components/lib/rule-words';

const RULE_MS = 160;
const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export type RuleRow = { rule: string; label: string; says: string; left: number; removed: number };

/** Walks through the rules of a search. It runs beside the bill and never holds it up. All numbers are those of the server. */
export function useNarrowing(counts: SearchResult['counts']) {
  const last = counts.length - 1;
  const [step, setStep] = useState(() => (still() ? last : 0));
  useEffect(() => {
    if (step >= last) return;
    const timer = setTimeout(() => setStep(step + 1), RULE_MS);
    return () => clearTimeout(timer);
  }, [step, last]);

  const rows: RuleRow[] = counts.map((count, i) => ({
    rule: count.rule, label: ruleWords(count).label, says: count.says,
    left: count.dishes_left, removed: i ? counts[i - 1]!.dishes_left - count.dishes_left : 0,
  }));
  return { rows, step, now: rows[step]!, done: step === last };
}
