import type { AskedFor, Profile } from '@/contract';
import { addRules, checkDish } from '@/domain/guard';
import { catalog } from '@/server/catalog';
import { readCuisines } from './cuisines';

const plain = (name: string) => name.replace(/\s*\(.*\)$/, '').toLowerCase();
const openIn = new Map(catalog.restaurants.filter(({ is_open }) => is_open).map(({ id, city }) => [id, city]));
const cuisineOf = new Map(catalog.restaurants.map(({ id, cuisine }) => [id, cuisine]));
/** People may omit the first words of a dish name. Check the longest names first. */
const NAMES = [...new Set(catalog.dishes.flatMap(({ name }) => [plain(name), plain(name).split(' ').slice(-2).join(' ')]))]
  .sort((a, b) => b.length - a.length);

/** "Dosa", "biryani": the last word of a name is a wish too. */
const KINDS = [...new Set(catalog.dishes.map(({ name }) => plain(name).split(' ').at(-1)!))];
/** "No …", "instead of the …", "you don't have …": the dish is named, and not wished for. */
const NOT_WISHED = /(?:\b(?:no|not|without|except|instead of|rather than)|n['’]t (?:want|have|like|need))\s+(?:(?:the|an?|any|that)\s+)?$/;
/** The user leaves it to Genie to take something else. */
const OR_ELSE = /\b(?:or|else|otherwise|similar|like it|ya|nahi to|warna)\b(?!\s*\|)/;

/** "… or cancel": the other way out is no other dish. */
const OR_NOTHING = /\b(?:or else|or|else|otherwise|nahi to|warna)\s+(?:just |then |please |mujhe )?(?:cancel|nothing|none|no (?:order|food|dish)|stop|skip|forget|leave it|don['’]?t|do not|kuchh? (?:nahi|mat)|rehne do|mat|order mat)\b/g;

type Named = {
  /** Dishes of the message that this user cannot get, with the reason: not sold in the city, or against diet or allergens. */
  impossible: string[];
  /** Those that the user wishes for, when the message names nothing else that he can get. Another dish then needs his agreement (D164). */
  only: string[];
};

/** The model gets `impossible` as a fact, so that it says so instead of quietly taking something similar. */
export function namedDishes(message: string, profile: Profile, asked: AskedFor | null): Named {
  const rules = addRules(profile, asked);
  const here = catalog.dishes.filter((dish) => openIn.get(dish.restaurant_id) === profile.city);
  const canGet = (rows: typeof here) => rows.some((dish) => checkDish(rules, dish).allowed);
  let rest = message.toLowerCase();
  const impossible: string[] = [];
  const only: string[] = [];
  let other = false;
  for (const name of NAMES) {
    const inMessage = new RegExp(`\\b${name}s?\\b`, 'g');
    const found = [...rest.matchAll(inMessage)];
    if (!found.length) continue;
    const wished = found.some(({ index }) => !NOT_WISHED.test(rest.slice(0, index)));
    rest = rest.replace(inMessage, ' | '); // the shorter name must not match inside the longer one
    const rows = here.filter((dish) => plain(dish.name).endsWith(name));
    if (canGet(rows)) {
      other ||= wished;
      continue;
    }
    impossible.push(`${name}: ${rows.length ? checkDish(rules, rows[0]!).why : `not sold in ${profile.city}`}`);
    if (wished) only.push(name);
  }
  if (!only.length) return { impossible, only };
  const wishes = rest.replace(OR_NOTHING, ' ').replace(/\b(?:no|without)\s+\p{L}+/gu, ' ');
  other ||= OR_ELSE.test(wishes)
    || KINDS.some((kind) => new RegExp(`\\b${kind}s?\\b`).test(wishes) && canGet(here.filter((dish) => plain(dish.name).endsWith(kind))))
    || readCuisines(wishes).some((cuisine) => canGet(here.filter((dish) => cuisineOf.get(dish.restaurant_id) === cuisine)));
  return { impossible, only: other ? [] : only };
}

/**
 * The dishes that an answer offers in place of one that cannot be had. A yes agrees to these and to no other.
 * `tried`: those that Genie wanted to add at once. Without a known name in the text, as in Hindi letters, they count as the offer.
 */
export function offeredDishes(text: string, tried: string[], profile: Profile, asked: AskedFor | null): string[] {
  const rules = addRules(profile, asked);
  const said = text.toLowerCase();
  const named = catalog.dishes.filter((dish) => openIn.get(dish.restaurant_id) === profile.city && said.includes(plain(dish.name)) && checkDish(rules, dish).allowed)
    .map(({ id }) => id);
  const both = named.filter((id) => tried.includes(id));
  return both.length ? both : named.length ? named : tried;
}
