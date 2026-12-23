'use client';

import { type CSSProperties, useEffect, useRef } from 'react';
import type { SearchResult } from '@/contract';
import { ruleWords } from './lib/rule-words';

/** Counts down from the number of the rule before. React holds the real number, so it stands there at the end in any case. */
function Falling({ from, to }: { from: number; to: number }) {
  const cell = useRef<HTMLElement>(null);
  useEffect(() => {
    const node = cell.current!;
    const start = performance.now();
    let request = requestAnimationFrame(function tick(now) {
      const part = Math.min(1, (now - start) / 220);
      node.textContent = String(Math.round(from + (to - from) * part));
      if (part < 1) request = requestAnimationFrame(tick);
    });
    return () => {
      cancelAnimationFrame(request);
      node.textContent = String(to);
    };
  }, [from, to]);
  return <b ref={cell}>{to}</b>;
}

type RuleStripProps = {
  counts: SearchResult['counts'];
  /** The rule at work. Without it the strip stands still and shows the result. */
  now?: number;
};

export function RuleStrip({ counts, now }: RuleStripProps) {
  const last = counts.length - 1;
  return (
    <section aria-label="Dishes remaining after each rule">
      <ol
        className="rules"
        data-long={counts.length > 7 || undefined}
        style={{ '--n': counts.length, '--half': Math.ceil(counts.length / 2) } as CSSProperties}
      >
        {counts.map((count, i) => {
          const state = now === undefined || i < now ? 'on' : i === now ? 'on now' : '';
          const end = i === last && (count.dishes_left ? 'fit' : 'none');
          return (
            <li key={count.rule} className={`${state} ${state && end ? end : ''}`} title={count.says}>
              {i === now && i > 0 ? <Falling from={counts[i - 1]!.dishes_left} to={count.dishes_left} /> : <b>{count.dishes_left}</b>}
              <span>{ruleWords(count).label}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
