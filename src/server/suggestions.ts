import { and, desc, eq, isNull } from 'drizzle-orm';
import { type AskedFor, type Profile, type Result, searchInputSchema, type Suggestions } from '@/contract';
import { ORDER_HISTORY_LIMIT } from '@/contract/policy';
import { db } from '@/db/client';
import { order } from '@/db/schema';
import { addRules, checkDish } from '@/domain/guard';
import { hourInIndia, MEAL_DISHES, mealAt } from '@/domain/meal';
import { searchCatalog } from '@/domain/search';
import { catalog, toDishCard, toRestaurantCard } from './catalog';
import { clockOf } from './orders';
import { loadRules, PROFILE_MISSING } from './users';

const HOW_MANY = 3;
/** An order whose question to the user nobody answered ended by the clock, without a row that says so. */
const wasCooked = (row: Parameters<typeof clockOf>[0]) => clockOf(row, new Date()).cancelled === null;

/** Usual dishes and an idea for this hour. `asked` holds rules of a conversation that are not on the cart yet. Changes nothing. */
export async function suggest(userId: string, asked: AskedFor | null = null, now = new Date()): Promise<Result<Suggestions>> {
  const own = await loadRules(userId);
  if (!own) return PROFILE_MISSING;
  const rules = addRules(own, asked);
  return { ok: true, ...(await usualOf(userId, rules)), now: suitsNow(rules, now) };
}

/** The kitchens this user has ordered from, the one with the most orders first and the latest of equals. A cancelled order says nothing. */
export async function favouriteRestaurants(userId: string) {
  const orders = await db.select({ receipt: order.receipt, placed_at: order.placed_at, cancelled_at: order.cancelled_at, kitchen: order.kitchen }).from(order)
    .where(and(eq(order.user_id, userId), isNull(order.cancelled_at))).orderBy(desc(order.placed_at)).limit(ORDER_HISTORY_LIMIT);
  const times = new Map<string, number>();
  for (const { receipt } of orders.filter(wasCooked)) times.set(receipt.restaurant.restaurant_id, (times.get(receipt.restaurant.restaurant_id) ?? 0) + 1);
  return [...times].sort(([, a], [, b]) => b - a).flatMap(([id, ordered_times]) => {
    const found = catalog.restaurants.find((row) => row.id === id);
    return found ? [{ name: found.name, restaurant_id: id, city: found.city, is_open: found.is_open, ordered_times }] : [];
  });
}

type Past = { times: number; quantity: number; last: Date };

async function usualOf(userId: string, rules: Profile): Promise<Pick<Suggestions, 'usual' | 'not_today'>> {
  const orders = await db.select({ receipt: order.receipt, bill: order.bill, placed_at: order.placed_at, cancelled_at: order.cancelled_at, kitchen: order.kitchen }).from(order)
    .where(and(eq(order.user_id, userId), isNull(order.cancelled_at))).orderBy(desc(order.placed_at)).limit(ORDER_HISTORY_LIMIT);
  const past = new Map<string, Past>();
  for (const { receipt, bill, placed_at } of orders.filter(wasCooked)) {
    // In a group order only what the host had: the taste of a friend is not the usual of this user.
    const lines = bill ? bill.filter(({ number }) => number === 0).flatMap((person) => person.lines) : receipt.items;
    for (const { dish_id, quantity } of lines) {
      const seen = past.get(dish_id);
      if (seen) seen.times += 1;
      else past.set(dish_id, { times: 1, quantity, last: placed_at });
    }
  }
  const usual: Suggestions['usual'] = [];
  const not_today: Suggestions['not_today'] = [];
  const ranked = [...past].sort(([, a], [, b]) => b.times - a.times || b.last.getTime() - a.last.getTime());
  for (const [dish_id, { times, quantity, last }] of ranked) {
    const dish = catalog.dishes.find(({ id }) => id === dish_id);
    const restaurant = catalog.restaurants.find(({ id }) => id === dish?.restaurant_id);
    if (!dish || !restaurant) continue;
    const verdict = checkDish(rules, dish);
    const why = !verdict.allowed ? verdict.why
      : restaurant.city !== rules.city ? `${restaurant.name} is in ${restaurant.city}, your profile says ${rules.city}`
      : !restaurant.is_open ? `${restaurant.name} is closed` : null;
    if (why) not_today.push({ dish_id, name: dish.name, restaurant: restaurant.name, why });
    else usual.push({ dish: toDishCard(dish), restaurant: toRestaurantCard(restaurant), times, quantity, last_ordered_at: last.toISOString() });
  }
  return { usual: usual.slice(0, HOW_MANY), not_today: not_today.slice(0, HOW_MANY) };
}

/** The same search as everywhere, on the dishes that suit the hour, so every rule of the user holds here too. */
function suitsNow(rules: Profile, now: Date): Suggestions['now'] {
  const hour = hourInIndia(now);
  const meal = mealAt(hour);
  const suits = catalog.dishes.filter(({ name }) => MEAL_DISHES[meal].dishes.some((part) => name.toLowerCase().includes(part)));
  const found = searchCatalog({ ...catalog, dishes: suits }, rules, searchInputSchema.parse({ limit: HOW_MANY }));
  const dishes = found.restaurants.flatMap(({ restaurant_id, dishes: [best] }) => {
    const place = catalog.restaurants.find(({ id }) => id === restaurant_id);
    return best && place ? [{ dish: best, restaurant: toRestaurantCard(place) }] : [];
  });
  const time = `It is ${hour % 12 || 12} ${hour < 12 ? 'am' : 'pm'} in India`;
  const name = meal.replace('_', ' ');
  return { hour, meal, dishes, says: dishes.length ? `${time}. These suit ${name} and fit your rules.` : `${time}. No dish for ${name} fits your rules in ${rules.city}.` };
}
