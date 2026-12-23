import { type Diet, type Profile, type SearchInput, searchInputSchema } from '@/contract';
import { addRules, checkDish, readAsk, stricter } from '@/domain/guard';
import { searchCatalog } from '@/domain/search';
import { catalog } from '@/server/catalog';

/** One tap that adds words to the sentence. `rule` is what these words mean for a search. */
export type Chip = { label: string; say: string; rule: Partial<SearchInput>; dishes: number };
export type Chips = { chips: Chip[]; fitting: number; dishes: number };

/** As in the prompt of the agent: "spicy" is 3 and more, "mild" is 1 and less. */
const SPICY = 3;
const MILD = 1;
const MOST_FOODS = 2;

const stepUp = (value: number, step: number) => Math.ceil(value / step) * step;
/** The value below which about a third of the rows lie. */
const third = (values: number[]) => values.sort((a, b) => a - b)[Math.floor(values.length / 3)];

/** Every chip comes from the profile and the dishes of the city. `now` is what the sentence already asks for. */
export function chipsFor(profile: Profile, now: SearchInput): Chips {
  const count = (more: Partial<SearchInput>) => {
    const input = searchInputSchema.parse({ ...now, ...more });
    // Only the stricter diet counts, whatever the chip says.
    const diet = [now.diet, more.diet].reduce<Diet>((strict, next) => (next ? stricter(strict, next) : strict), 'nonveg');
    const foods = [...(now.exclude_allergens ?? []), ...(more.exclude_allergens ?? [])];
    return searchCatalog(catalog, addRules(profile, readAsk({ diet, exclude_allergens: foods })), input);
  };
  const places = new Map(catalog.restaurants.filter(({ city, is_open }) => city === profile.city && is_open).map((row) => [row.id, row]));
  const mine = catalog.dishes.filter((dish) => places.has(dish.restaurant_id) && checkDish(profile, dish).allowed);
  const price = third(mine.map((dish) => dish.price));
  const minutes = third(mine.map((dish) => dish.prep_minutes));
  const foods = new Map<string, number>();
  for (const food of mine.flatMap(({ allergens }) => allergens)) foods.set(food, (foods.get(food) ?? 0) + 1);

  const wishes: Omit<Chip, 'dishes'>[] = [
    ...(stricter(profile.diet, 'veg') !== profile.diet ? [{ label: 'Veg', say: "I'm vegetarian", rule: { diet: 'veg' as const } }] : []),
    ...(profile.diet !== 'jain' ? [{ label: 'Jain', say: 'Jain food', rule: { diet: 'jain' as const } }] : []),
    { label: 'Spicy', say: 'something spicy', rule: { min_spice: SPICY } },
    { label: 'Mild', say: 'something mild', rule: { max_spice: MILD } },
    ...[...foods].sort(([, a], [, b]) => b - a).slice(0, MOST_FOODS).map(([food]) => {
      const name = food.replace('_', ' ');
      return { label: `No ${name}`, say: `no ${name}`, rule: { exclude_allergens: [name] } };
    }),
    ...(price ? [stepUp(price, 50)].map((limit) => ({ label: `Under ₹${limit}`, say: `under ₹${limit}`, rule: { max_price: limit } })) : []),
    // Travel comes on top of the cooking, so the step is a wide one.
    ...(minutes ? [stepUp(minutes + 10, 10)].map((limit) => ({ label: `In ${limit} min`, say: `in ${limit} minutes`, rule: { max_eta_minutes: limit } })) : []),
  ];
  const { counts, fitting_dishes } = count({});
  return {
    chips: wishes.map((wish) => ({ ...wish, dishes: count(wish.rule).fitting_dishes })),
    fitting: fitting_dishes,
    dishes: counts[0]?.dishes_left ?? 0,
  };
}
