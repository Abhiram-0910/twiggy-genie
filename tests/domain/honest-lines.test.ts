import { describe, expect, it } from 'vitest';
import { type Dish, searchInputSchema } from '@/contract';
import { STATUS_SECONDS } from '@/contract/policy';
import { nameWords, noteWords, whyWords } from '@/components/lib/rule-words';
import { WORDS } from '@/components/words';
import { cheaperNote, cheaperOf, readCheaperNote } from '@/domain/cheaper';
import { checkDish } from '@/domain/guard';
import { nameNote } from '@/domain/kitchen-name';
import { KEYS, ORDERS, ranker, rankingLabel, type Sort, whyFirst, whyNext } from '@/domain/ranking';
import { CANCEL_NOTE } from '@/domain/receipt';
import { searchCatalog } from '@/domain/search';
import { orderProgress, secondsToCancel } from '@/domain/status';
import { catalog } from '@/server/catalog';

const anyone = { diet: 'nonveg' as const, allergens: [] };
const twins = (dish: Dish) => catalog.dishes.filter((other) => other.restaurant_id === dish.restaurant_id && other.name === dish.name && other.id !== dish.id);
const kind = (dish: Dish) => JSON.stringify([dish.veg_type, [...dish.allergens].sort(), dish.spice_level]);

describe('the same dish for less', () => {
  it('finds what the data has: 510 names at different prices in one kitchen', () => {
    const names = new Set(catalog.dishes.filter((dish) => cheaperOf(dish, catalog.dishes, anyone)).map(({ restaurant_id, name }) => `${restaurant_id} ${name}`));
    expect(names.size).toBe(510);
  });
  it('names only a dish of the same kitchen and name that costs less and that the eater may have, for every dish and diet', () => {
    for (const diet of ['veg', 'jain', 'eggetarian', 'nonveg'] as const) for (const allergens of [[], ['dairy' as const], ['peanut' as const, 'gluten' as const]]) for (const dish of catalog.dishes) {
      const found = cheaperOf(dish, catalog.dishes, { diet, allergens });
      const possible = twins(dish).filter((other) => other.price < dish.price && checkDish({ diet, allergens }, other).allowed);
      expect(found !== undefined).toBe(possible.length > 0);
      if (!found) continue;
      expect(possible).toContain(found.dish);
      expect(found.less).toBe(dish.price - found.dish.price);
      expect(found.differs.length === 0).toBe(kind(found.dish) === kind(dish));
      if (found.differs.length) expect(possible.some((other) => kind(other) === kind(dish))).toBe(false);
    }
  });
  it('says it with the price, and names what differs', () => {
    const pairs = catalog.dishes.flatMap((dish) => { const cheaper = cheaperOf(dish, catalog.dishes, anyone); return cheaper ? [{ dish, cheaper }] : []; });
    const same = pairs.find(({ cheaper }) => !cheaper.differs.length)!;
    expect(cheaperNote(same.cheaper, 1)).toBe(`${same.dish.name}: the same dish is also listed here for ${same.cheaper.dish.price} rupees, ${same.cheaper.less} less.`);
    const other = pairs.find(({ dish, cheaper }) => cheaper.dish.spice_level !== dish.spice_level)!;
    expect(cheaperNote(other.cheaper, 2)).toMatch(new RegExp(`less for each\\. It differs: .*spice ${other.cheaper.dish.spice_level} instead of ${other.dish.spice_level}`));
    for (const { cheaper } of pairs) {
      expect(readCheaperNote(cheaperNote(cheaper, 1))).toMatchObject({ name: cheaper.dish.name, price: cheaper.dish.price, less: cheaper.less, differs: { length: cheaper.differs.length } });
      for (const language of ['hi', 'te'] as const) expect(noteWords(cheaperNote(cheaper, 1), WORDS[language])).not.toMatch(/listed here|instead of|differs|does not/);
    }
  });
});

describe('cancelling, said before the yes', () => {
  it('takes its number from the order clock', () => {
    expect(CANCEL_NOTE).toBe(`You can cancel at no cost until the kitchen starts to cook, about ${STATUS_SECONDS.preparing} seconds after your yes.`);
    const placed = new Date('2026-12-27T09:00:00Z');
    for (const after of [0, 1, 59, 60, 89]) expect(secondsToCancel(orderProgress(placed, null, new Date(placed.getTime() + after * 1000)))).toBe(STATUS_SECONDS.preparing - after);
    for (const after of [90, 149, 300]) expect(secondsToCancel(orderProgress(placed, null, new Date(placed.getTime() + after * 1000)))).toBeNull();
  });
  it('knows no number while the kitchen waits for an answer', () => {
    const placed = new Date('2026-12-27T09:00:00Z');
    expect(secondsToCancel(orderProgress(placed, null, new Date(placed.getTime() + 80_000), { seconds: 0, holds: true }))).toBeNull();
  });
});

describe('why a dish stands where it stands', () => {
  /** The sorting as it was written until 27 Dec 2026. */
  type Row = { dish: Dish; eta: number };
  const rank = (a: Row, b: Row) => b.dish.rating - a.dish.rating || a.eta - b.eta || a.dish.price - b.dish.price || a.dish.id.localeCompare(b.dish.id);
  const OLD: Record<Sort, typeof rank> = { rating: rank, price: (a, b) => a.dish.price - b.dish.price || rank(a, b), eta: (a, b) => a.eta - b.eta || rank(a, b) };
  const rows = catalog.dishes.map((dish, index) => ({ dish, eta: 20 + (index * 7) % 23 }));
  it.each(Object.keys(ORDERS) as Sort[])('sorts all dishes by %s as before', (sort) => {
    expect([...rows].sort(ranker(sort))).toEqual([...rows].sort(OLD[sort]));
  });
  it('gives the reason that is true', () => {
    const row = (id: string, rating: number, eta: number, price: number) => ({ dish: { id, rating, price }, eta });
    const [a, b, c] = [row('D1', 4.5, 20, 100), row('D2', 4.5, 25, 90), row('D3', 4, 10, 80)];
    expect(whyFirst([a!], 'rating')).toBe('The only one that fits.');
    expect(whyFirst([c!, a!, b!], 'eta')).toBe('First, because it arrives soonest of the 3 that fit.');
    expect(whyFirst([a!, b!, c!], 'rating')).toBe('First of the 2 with the same dish rating, because it arrives soonest.');
    expect(whyNext(a!, b!, 'rating')).toBe('Behind the one before, because it arrives later.');
    expect(whyNext(b!, c!, 'rating')).toBe('Behind the one before, because its dish rating is lower.');
  });
  it('stands at each result of a real search, in three languages', () => {
    for (const sort of [undefined, 'eta', 'price', 'rating'] as const) {
      const { restaurants, ranking } = searchCatalog(catalog, { city: 'Bengaluru', address: null, budget: null, unlabelled_allergies: [], ...anyone }, searchInputSchema.parse({ sort, limit: 20 }));
      expect(ranking).toBe(rankingLabel(sort ?? 'rating'));
      expect(restaurants[0]!.why).toMatch(/^First/);
      for (const { why } of restaurants) for (const language of ['hi', 'te'] as const) expect(whyWords(why!, WORDS[language])).not.toMatch(/[a-z]{3}/i);
    }
  });
  it('has words for every key, in the books too', () => {
    for (const { first, next, same } of Object.values(KEYS)) for (const words of same === 'dish ID' ? [first, next] : [first, next, same]) for (const language of ['hi', 'te'] as const) expect(WORDS[language].any(words)).not.toBe(words);
  });
});

describe('what the name of a kitchen promises', () => {
  const note = (name: string) => nameNote(catalog, catalog.restaurants.find((one) => one.name.endsWith(` ${name}`))!);
  it('says it only when no dish and no cuisine of the menu has the food', () => {
    for (const restaurant of catalog.restaurants) {
      const said = nameNote(catalog, restaurant)?.match(/^The name says (\w+), the menu has none\.$/)?.[1];
      const menu = catalog.dishes.filter(({ restaurant_id }) => restaurant_id === restaurant.id).map(({ name }) => name).join(' ').toLowerCase();
      if (said) expect(`${menu} ${restaurant.cuisine}`.toLowerCase()).not.toContain(said);
    }
  });
  it('knows the ones of the data', () => {
    expect(note('7')).toBe('The name says dosa, the menu has none.'); // sells desserts
    expect(note('96')).toBe('The name says biryani, the menu has none.'); // sells seafood
    expect(note('45')).toBeUndefined(); // street food is what that word means
    expect(catalog.restaurants.filter((one) => nameNote(catalog, one))).toHaveLength(28);
    expect(nameWords(note('7')!, WORDS.hi)).toMatch(/^नाम में dosa/);
  });
});
