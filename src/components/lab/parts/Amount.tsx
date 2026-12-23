'use client';

import { useLayoutEffect, useRef } from 'react';

const MS = 250;

/** A number that counts to its new value. React holds the real one, so it is right in any case. */
export function Amount({ value, className }: { value: number; className?: string }) {
  const cell = useRef<HTMLSpanElement>(null);
  const shown = useRef(value);
  // Before the browser paints, or the new number would flash up for one frame.
  useLayoutEffect(() => {
    const node = cell.current!;
    const from = shown.current;
    if (from === value || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      shown.current = value;
      return;
    }
    node.textContent = from.toLocaleString('en-IN');
    const start = performance.now();
    let request = requestAnimationFrame(function tick(now) {
      const part = Math.min(1, Math.max(0, (now - start) / MS));
      shown.current = Math.round(from + (value - from) * (1 - (1 - part) ** 3));
      node.textContent = shown.current.toLocaleString('en-IN');
      if (part < 1) request = requestAnimationFrame(tick);
    });
    return () => {
      cancelAnimationFrame(request);
      node.textContent = value.toLocaleString('en-IN');
    };
  }, [value]);
  return <span ref={cell} className={className} style={{ fontVariantNumeric: 'tabular-nums' }}>{value.toLocaleString('en-IN')}</span>;
}
