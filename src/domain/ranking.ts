import type { Dish, SearchInput } from '@/contract';

/** What a place in the results is decided by. */
export type Ranked = { dish: Pick<Dish, 'id' | 'rating' | 'price'>; eta: number };
type Key = 'rating' | 'eta' | 'price' | 'id';
export type Sort = NonNullable<SearchInput['sort']>;

/** The only list of what counts. The search sorts by it, and every sentence about the order of the results is written from it. */
export const KEYS: Record<Key, { compare: (a: Ranked, b: Ranked) => number; /** In the sentence about a whole result. */ order: string; same: string; first: string; next: string }> = {
  rating: { compare: (a, b) => b.dish.rating - a.dish.rating, order: 'higher dish rating', same: 'dish rating', first: 'it has the highest dish rating', next: 'its dish rating is lower' },
  eta: { compare: (a, b) => a.eta - b.eta, order: 'shorter ETA', same: 'arrival time', first: 'it arrives soonest', next: 'it arrives later' },
  price: { compare: (a, b) => a.dish.price - b.dish.price, order: 'lower price', same: 'price', first: 'it costs least', next: 'it costs more' },
  id: { compare: (a, b) => a.dish.id.localeCompare(b.dish.id), order: 'dish ID in ascending order', same: 'dish ID', first: 'its dish ID is the lowest', next: 'its dish ID is higher' },
};
/** What counts first, second, third and last, for each way to sort. */
export const ORDERS: Record<Sort, Key[]> = {
  rating: ['rating', 'eta', 'price', 'id'],
  eta: ['eta', 'rating', 'price', 'id'],
  price: ['price', 'rating', 'eta', 'id'],
};
export const DEFAULT_SORT: Sort = 'rating';

export const ranker = (sort: Sort) => (a: Ranked, b: Ranked) => ORDERS[sort].reduce((result, key) => result || KEYS[key].compare(a, b), 0);

export function rankingLabel(sort: Sort): string {
  const [first, ...rest] = ORDERS[sort].map((key) => KEYS[key].order);
  return `${first!.charAt(0).toUpperCase()}${first!.slice(1)} comes first, then ${rest.slice(0, -1).join(', ')}, and ${rest.at(-1)}.`;
}

/** Why the first of the sorted dishes is the first: the first thing in which no other one is as good. */
export function whyFirst(sorted: Ranked[], sort: Sort): string {
  if (sorted.length === 1) return 'The only one that fits.';
  let level = sorted;
  const same: string[] = [];
  for (const key of ORDERS[sort]) {
    const equal = level.filter((one) => KEYS[key].compare(level[0]!, one) === 0);
    if (equal.length === 1) return same.length ? `First of the ${level.length} with the same ${same.join(' and ')}, because ${KEYS[key].first}.` : `First, because ${KEYS[key].first} of the ${sorted.length} that fit.`;
    same.push(KEYS[key].same);
    level = equal;
  }
  return 'First.';
}

/** Why a dish stands behind the one before it. */
export const whyNext = (before: Ranked, one: Ranked, sort: Sort) => `Behind the one before, because ${KEYS[ORDERS[sort].find((key) => KEYS[key].compare(before, one) !== 0) ?? 'id'].next}.`;
