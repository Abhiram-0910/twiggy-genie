import type { AskedFor, Profile } from '@/contract';
import { addRules, checkDish } from '@/domain/guard';
import { catalog } from '@/server/catalog';

const plain = (name: string) => name.replace(/\s*\(.*\)$/, '').toLowerCase();
const openIn = new Map(catalog.restaurants.filter(({ is_open }) => is_open).map(({ id, city }) => [id, city]));
/** "hyderabadi chicken biryani" is also asked for as "chicken biryani". The longest name comes first. */
const NAMES = [...new Set(catalog.dishes.flatMap(({ name }) => [plain(name), plain(name).split(' ').slice(-2).join(' ')]))]
  .sort((a, b) => b.length - a.length);

/**
 * Dishes that the message names and this user cannot get, with the reason: not sold in the city, or against diet or allergens.
 * The model gets this as a fact, so that it says so instead of quietly taking something similar.
 */
export function impossibleDishes(message: string, profile: Profile, asked: AskedFor | null): string[] {
  const rules = addRules(profile, asked);
  let rest = message.toLowerCase();
  const found: string[] = [];
  for (const name of NAMES) {
    const inMessage = new RegExp(`\\b${name}s?\\b`, 'g');
    if (!inMessage.test(rest)) continue;
    rest = rest.replace(inMessage, ' | '); // so "fried rice" is not found again inside "egg fried rice"
    const rows = catalog.dishes.filter((dish) => plain(dish.name).endsWith(name) && openIn.get(dish.restaurant_id) === profile.city);
    if (!rows.length) found.push(`${name}: not sold in ${profile.city}`);
    else if (rows.every((dish) => !checkDish(rules, dish).allowed)) found.push(`${name}: ${checkDish(rules, rows[0]!).why}`);
  }
  return found;
}
