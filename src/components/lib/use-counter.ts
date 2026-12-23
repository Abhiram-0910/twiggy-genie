'use client';

import { type RefObject, useEffect, useRef, useState } from 'react';
import type { SearchResult } from '@/contract';
import { type Counter, openCounter } from './plates';

const POUR_MS = 700;
const LAST_MS = 450;
/** With few rules each one gets more time, with many less: the counter should end before the bill comes. */
const ruleMs = (rules: number) => Math.min(520, Math.max(180, 1600 / rules));

/** Walks through the counts of a search, one rule after another. `hurry` ends it at once: the bill never waits for it. */
export function useCounter(counts: SearchResult['counts'], hurry: boolean, canvas: RefObject<HTMLCanvasElement | null>) {
  const last = counts.length - 1;
  const [moves] = useState(() => !hurry && !window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [step, setStep] = useState(moves ? 0 : last);
  const [ended, setEnded] = useState(!moves);
  const counter = useRef<Counter | null>(null);
  const total = counts[0]?.dishes_left ?? 0;
  const done = ended || hurry;
  const shown = done ? last : step;

  useEffect(() => {
    if (!moves || !canvas.current) return;
    counter.current = openCounter(canvas.current, total);
    return () => counter.current?.close();
  }, [moves, total, canvas]);

  useEffect(() => {
    if (!shown) return;
    counter.current?.keep(counts[shown]!.dishes_left);
    if (shown === last) counter.current?.crown();
  }, [shown, last, counts]);

  useEffect(() => {
    if (done) return;
    const wait = step === 0 ? POUR_MS : step < last ? ruleMs(last) : LAST_MS;
    const timer = setTimeout(() => (step < last ? setStep(step + 1) : setEnded(true)), wait);
    return () => clearTimeout(timer);
  }, [done, step, last]);

  return { moves, step: shown, done };
}
