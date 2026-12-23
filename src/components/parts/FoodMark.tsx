import type { DishCard } from '@/contract';

const NAMES: Record<DishCard['veg_type'], string> = { veg: 'Veg', egg: 'With egg', nonveg: 'Non-veg' };

/** The food mark of Indian packs, with its meaning for a screen reader. */
export const FoodMark = ({ type }: { type: DishCard['veg_type'] }) => <i className={`mark ${type}`} role="img" aria-label={NAMES[type]} />;
