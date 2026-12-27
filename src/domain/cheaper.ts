import type { Dish, Profile } from '@/contract';
import { checkDish } from './guard';

/** One difference between two dishes of the same name, from the present one to the cheaper one. */
export type Differs = { spice: [from: number, to: number] } | { veg_type: [from: Dish['veg_type'], to: Dish['veg_type']] } | { lists: string } | { lists_not: string };
export type Cheaper = { dish: Dish; less: number; differs: Differs[] };

function differences(now: Dish, then: Dish): Differs[] {
  return [
    ...(now.veg_type === then.veg_type ? [] : [{ veg_type: [now.veg_type, then.veg_type] as [Dish['veg_type'], Dish['veg_type']] }]),
    ...then.allergens.filter((food) => !now.allergens.includes(food)).map((lists) => ({ lists })),
    ...now.allergens.filter((food) => !then.allergens.includes(food)).map((lists_not) => ({ lists_not })),
    ...(now.spice_level === then.spice_level ? [] : [{ spice: [now.spice_level, then.spice_level] as [number, number] }]),
  ];
}

/** The same name in the same kitchen for less, if the eater may have it. One that differs in nothing comes before a cheaper one that differs. */
export function cheaperOf(dish: Dish, dishes: Dish[], eater: Pick<Profile, 'diet' | 'allergens'>): Cheaper | undefined {
  return dishes
    .filter((other) => other.restaurant_id === dish.restaurant_id && other.name === dish.name && other.price < dish.price && checkDish(eater, other).allowed)
    .map((other) => ({ dish: other, less: dish.price - other.price, differs: differences(dish, other) }))
    .sort((a, b) => Math.min(a.differs.length, 1) - Math.min(b.differs.length, 1) || b.less - a.less || a.dish.id.localeCompare(b.dish.id))[0];
}

const says = (one: Differs) => ('spice' in one ? `spice ${one.spice[1]} instead of ${one.spice[0]}` : 'veg_type' in one ? `${one.veg_type[1]} instead of ${one.veg_type[0]}` : 'lists' in one ? `lists ${one.lists}` : `does not list ${one.lists_not}`);

export const cheaperNote = ({ dish, less, differs }: Cheaper, quantity: number) => (
  `${dish.name}: the same dish is also listed here for ${dish.price} rupees, ${less} less${quantity > 1 ? ' for each' : ''}.${differs.length ? ` It differs: ${differs.map(says).join(', ')}.` : ''}`
);
const NOTE = /^(.+): the same dish is also listed here for (\d+) rupees, (\d+) less( for each)?\.(?: It differs: (.+)\.)?$/;
/** The values of such a note. The page puts its button there and says it in its own language. */
export function readCheaperNote(note: string) {
  const [, name, price, less, each, differs] = note.match(NOTE) ?? [];
  return name === undefined ? undefined : { name, price: Number(price), less: Number(less), each: each !== undefined, differs: differs?.split(', ') ?? [] };
}
