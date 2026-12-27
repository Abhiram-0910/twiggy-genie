import type { Catalog, Restaurant } from '@/contract';

/** A mix of spices is no dish, though the names of dishes end with it. */
const NO_DISH = new Set(['masala']);
/** The food of a whole cuisine: whoever cooks it sells that food, whatever its dishes are called. */
const OF_CUISINE: Partial<Record<string, Restaurant['cuisine']>> = { chaat: 'Street Food' };

const wordsOf = (name: string): string[] => name.toLowerCase().replace(/\(.*?\)/g, ' ').match(/\p{L}+/gu) ?? [];
type Menus = { foods: Set<string>; words: Map<string, Set<string>> };
const known = new WeakMap<Catalog['dishes'], Menus>();
function menusOf(dishes: Catalog['dishes']): Menus {
  const found = known.get(dishes) ?? { foods: new Set<string>(), words: new Map<string, Set<string>>() };
  if (known.has(dishes)) return found;
  for (const { name, restaurant_id } of dishes) {
    const words = wordsOf(name);
    if (words.length && !NO_DISH.has(words.at(-1)!)) found.foods.add(words.at(-1)!);
    const menu = found.words.get(restaurant_id) ?? new Set();
    words.forEach((word) => menu.add(word));
    found.words.set(restaurant_id, menu);
  }
  known.set(dishes, found);
  return found;
}

/** The name of a kitchen promises a food that stands in no dish and no cuisine of its menu. Only from the data. */
export function nameNote({ dishes }: Pick<Catalog, 'dishes'>, { id, name, cuisine }: Restaurant): string | undefined {
  const { foods, words } = menusOf(dishes);
  const menu = words.get(id);
  const missing = wordsOf(name).filter((word) => foods.has(word) && !menu?.has(word) && !wordsOf(cuisine).includes(word) && OF_CUISINE[word] !== cuisine);
  return menu && missing.length ? `The name says ${missing.join(' and ')}, the menu has none.` : undefined;
}
