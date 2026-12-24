import { dishKind } from '@/components/lib/dish-kind';
import { DRAWINGS } from './dish-drawings';

/** A drawn sticker with a white edge for the kind of dish. The name stands beside it, so it says nothing to a screen reader. */
export function Sticker({ dish }: { dish: string }) {
  const drawing = DRAWINGS[dishKind(dish)] ?? DRAWINGS.plate;
  return (
    <svg viewBox="-10 -12 140 112" aria-hidden="true" strokeLinejoin="round" strokeLinecap="round">
      <g stroke="#fff" strokeWidth="14" fill="#fff">{drawing}</g>
      <g stroke="#171312" strokeWidth="3" fill="#fff">{drawing}</g>
    </svg>
  );
}
