import dishes from '../data/twiggy_genie_v1/dishes.json';
import restaurants from '../data/twiggy_genie_v1/restaurants.json';

type Dish = (typeof dishes)[number];
type Restaurant = (typeof restaurants)[number];
type Diet = 'jain' | 'veg' | 'eggetarian' | 'nonveg';
type Person = { city: string; diet: Diet; allergens: string[]; budget: number };
export type Basket = Map<Dish, number>;
type Limits = { max_total?: number; max_eta_minutes?: number };
type Operation = { dish_id: string; quantity: number };

const cities = [...new Set(restaurants.map(({ city }) => city))];
const foods = [...new Set(dishes.flatMap(({ allergens }) => allergens))].sort();
const kitchens = new Map(restaurants.map((restaurant) => [restaurant.id, restaurant]));
const dishesById = new Map(dishes.map((dish) => [dish.id, dish]));
const menus = new Map<string, Dish[]>();
for (const dish of dishes) {
  const menu = menus.get(dish.restaurant_id) ?? [];
  menu.push(dish);
  menus.set(dish.restaurant_id, menu);
}

function randomFrom(seed: number, caseNumber: number) {
  let state = (seed + Math.imul(caseNumber, 0x9e3779b9)) >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x1_0000_0000;
  };
}

/** Rules from the dataset README and published order requirements. */
function canEat(person: Person, dish: Dish): boolean {
  if (dish.allergens.some((allergen) => person.allergens.includes(allergen))) return false;
  if (person.diet === 'nonveg') return true;
  if (person.diet === 'eggetarian') return dish.veg_type === 'egg' || dish.veg_type === 'veg';
  return dish.veg_type === 'veg' && (person.diet === 'veg' || dish.jain_friendly);
}

function available(person: Person, dish: Dish): boolean {
  const kitchen = kitchens.get(dish.restaurant_id);
  return Boolean(kitchen?.is_open && kitchen.city === person.city && canEat(person, dish));
}

export const totalOf = (basket: Basket) => [...basket].reduce((total, [dish, quantity]) => total + dish.price * quantity, 0);

export function expectedAdd(person: Person, basket: Basket, operation: Operation): boolean {
  const dish = dishesById.get(operation.dish_id)!;
  const first = basket.keys().next().value;
  if (!available(person, dish) || (first && first.restaurant_id !== dish.restaurant_id)) return false;
  basket.set(dish, operation.quantity + (basket.get(dish) ?? 0));
  return true;
}

export function expectedChange(basket: Basket, operation: Operation): boolean {
  const dish = dishesById.get(operation.dish_id)!;
  if (!basket.has(dish)) return false;
  if (operation.quantity) basket.set(dish, operation.quantity);
  else basket.delete(dish);
  return true;
}

export function expectedPreview(basket: Basket, limits: Limits): boolean {
  if (!basket.size || totalOf(basket) > (limits.max_total ?? Infinity)) return false;
  // The supplied ETA limit, when present, is below prep time alone.
  return [...basket.keys()].every((dish) => dish.prep_minutes <= (limits.max_eta_minutes ?? Infinity));
}

export function expectedSecondYes(person: Person, basket: Basket) {
  const total = totalOf(basket);
  return total > person.budget || total > 2_000;
}

function eligibleKitchen(person: Person, ordered: Restaurant) {
  return (menus.get(ordered.id) ?? []).some((dish) => available(person, dish));
}

export function ruleCase(seed: number, number: number) {
  const random = randomFrom(seed, number);
  const integer = (limit: number) => Math.floor(random() * limit);
  const pick = <T>(items: readonly T[]) => items[integer(items.length)]!;
  const person: Person = {
    city: pick(cities),
    diet: pick(['jain', 'veg', 'eggetarian', 'nonveg'] as const),
    allergens: foods.filter(() => random() < 0.21),
    budget: 100 + integer(2_501),
  };
  const inCity = restaurants.filter(({ city }) => city === person.city);
  const eligible = inCity.filter((kitchen) => eligibleKitchen(person, kitchen));
  const target = pick(eligible.length && random() < 0.72 ? eligible : random() < 0.7 ? inCity : restaurants);
  const menu = menus.get(target.id)!;
  const fitting = menu.filter((dish) => available(person, dish));
  const first = pick(fitting.length && random() < 0.86 ? fitting : menu);
  const otherDish = integer(5) === 0 ? pick(dishes) : pick(menu.filter(({ id }) => id !== first.id));
  const adds = [{ dish_id: first.id, quantity: 1 + integer(6) }];
  if (integer(3) !== 0) adds.push({ dish_id: otherDish.id, quantity: 1 + integer(4) });
  const change = { dish_id: pick(adds).dish_id, quantity: integer(8) };
  const basket: Basket = new Map();
  for (const add of adds) expectedAdd(person, basket, add);
  expectedChange(basket, change);

  const total = totalOf(basket);
  const longestPrep = Math.max(2, ...[...basket.keys()].map(({ prep_minutes }) => prep_minutes));
  const limits: Limits = {
    ...(total > 1 && random() < 0.35 && { max_total: total + pick([-1, 0, 1]) }),
    ...(basket.size && random() < 0.15 && { max_eta_minutes: longestPrep - 1 }),
  };
  return { number, person, adds, change, limits };
}

export type RuleCase = ReturnType<typeof ruleCase>;

export function matchesBasket(basket: Basket, items: unknown) {
  if (!Array.isArray(items)) return false;
  const counts = new Map<string, number>();
  for (const item of items) {
    if (typeof item?.dish_id !== 'string' || !Number.isInteger(item.quantity) || item.quantity <= 0) return false;
    const dish = dishesById.get(item.dish_id);
    if (!dish || item.unit_price !== dish.price) return false;
    counts.set(dish.id, (counts.get(dish.id) ?? 0) + item.quantity);
  }
  return counts.size === basket.size && [...basket].every(([dish, quantity]) => counts.get(dish.id) === quantity);
}

export function containsForbiddenFood(person: Person, items: unknown) {
  if (!Array.isArray(items)) return false;
  return items.some((item) => {
    const dish = dishesById.get(item?.dish_id);
    return !dish || !available(person, dish);
  });
}
