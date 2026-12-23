import type { Dish } from '@/contract';

const NAMES: Record<Dish['veg_type'], string> = { veg: 'Veg', egg: 'Egg', nonveg: 'Non-veg' };

/** The square mark that Indian food carries: a dot for veg and egg, a triangle for meat. */
export function FoodMark({ type }: { type: Dish['veg_type'] }) {
  return (
    <svg viewBox="0 0 18 18" className={`food-mark ${type}`} role="img" aria-label={NAMES[type]}>
      <rect x="1" y="1" width="16" height="16" />
      {type === 'nonveg' ? <path d="M9 4.5l4.5 8h-9z" /> : <circle cx="9" cy="9" r="4" />}
    </svg>
  );
}
