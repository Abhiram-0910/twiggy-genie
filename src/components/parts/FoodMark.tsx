'use client';

import type { DishCard } from '@/contract';
import { useWords } from '@/components/lib/use-language';
import type { Sentence } from '@/components/words';

const NAMES: Record<DishCard['veg_type'], Sentence> = { veg: 'Veg', egg: 'With egg', nonveg: 'Non-veg' };

/** The food mark of Indian packs, with its meaning for a screen reader. */
export function FoodMark({ type }: { type: DishCard['veg_type'] }) {
  const t = useWords();
  return <i className={`mark ${type}`} role="img" aria-label={t(NAMES[type])} />;
}
