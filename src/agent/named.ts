import type { AskedFor, Dish, Profile } from '@/contract';
import { addRules, checkDish } from '@/domain/guard';
import { catalog } from '@/server/catalog';
import { readCuisines } from './cuisines';
import { plain } from './plain';
import { withoutKitchens } from './order-question';
import { sumsIn } from './quantity';

const baseOf = (name: string) => name.replace(/\s*\(.*\)$/, '').toLowerCase();
const openIn = new Map(catalog.restaurants.filter(({ is_open }) => is_open).map(({ id, city }) => [id, city]));
const kitchenOf = new Map(catalog.restaurants.map(({ id, name }) => [id, plain(name)]));
const cuisineOf = new Map(catalog.restaurants.map(({ id, cuisine }) => [id, cuisine]));
/** People may omit the first words of a dish name. Check the longest names first. */
const NAMES = [...new Set(catalog.dishes.flatMap(({ name }) => [baseOf(name), baseOf(name).split(' ').slice(-2).join(' ')]))]
  .sort((a, b) => b.length - a.length);

/** "Dosa", "biryani": the last word of a name is a wish too. */
const KINDS = [...new Set(catalog.dishes.map(({ name }) => baseOf(name).split(' ').at(-1)!))];
/** "No …", "instead of the …", "you don't have …": the dish is named, and not wished for. */
const NOT_WISHED = /(?:\b(?:no|not|without|except|instead of|rather than)|n['’]t (?:want|have|like|need))\s+(?:(?:the|an?|any|that)\s+)?$/;
/** "If it is not available", "don't mind": a no that refuses nothing. */
const NO_REFUSAL = /\b(?:(?:if|agar) (?:\p{L}+ ){0,3})?(?:not|\p{L}+n't|nahi+n?) (?:available|there|possible|in stock|have (?:it|that)|mind|hai|ho|mil\p{L}*)\b|\b(?:if )?(?:it's |it is )?unavailable\b/gu;
/** "A dosa without onion", "not too spicy", "if possible", "or no order": what is refused here is no dish. */
const SMALL_NO = /\b(?:no|without|bina)\s+\p{L}+|\bnot (?:too|very|so|that) \p{L}+|\bif (?:possible|available|you can)\b/gu;
/** A part of the message with one of these names no wish: "otherwise, forget the rice", "if it is a dosa". */
const REFUSES = /(?<!\p{L})(?:no|not|nothing|none|never|cancel|forget|skip|stop|leave|drop|\p{L}+n't|dont|cant|unless|if|nahi+n?|mat|rehne|bina|agar|नहीं|मत|रहने|रद्द|vaddu|voddu|వద్దు)(?!\p{L})/u;
const ANY = '(?:something|anything|whatever|any|another|some other|kuchh?|koi)';
const LIKE = '(?:else|similar|close|closest|nearest|comparable|like (?:it|that|this)|other|different|aur|bhi|milta(?: julta)?)';
const FINE = '(?:is |are |would be |will be )?(?:fine|ok|okay|good|great|works?|will do|chalega|chalegi|chal jaa?yega|de ?do|theek)';
/**
 * A clear word that something else may come: "or something similar", "anything close is fine", "ya kuch aur". Everything that is not
 * clear keeps the lock of D164: a question costs one message, a dish that nobody wanted costs money.
 */
const AGREES = new RegExp([
  `^(?:then |maybe |just |please )?${ANY} ${LIKE}(?: please| instead)?$`,
  `\\b(?:or|else|otherwise|ya|warna|nahi to|aur nahi to) (?:just |maybe |please |phir )?(?:${ANY}|you (?:choose|decide|pick))(?!\\p{L})`,
  `\\b(?:give|get|bring|send|order|take|pick|choose)(?: me)? ${ANY} ${LIKE}(?!\\p{L})`,
  `\\b(?:${ANY}|(?:an? )?(?:similar|close|closest|nearest|alternative|substitute|replacement))(?: \\p{L}+){0,3} ${FINE}(?!\\p{L})`,
  '(?:या|वरना) (?:फिर )?(?:कुछ|कोई) (?:और|भी|मिलता)|(?:कुछ|कोई) (?:और|भी)(?: भी)? (?:चलेगा|दे दो|ठीक)|(?:లేదా|లేకపోతే) (?:ఇంకేదైనా|వేరే|అలాంటి|ఏదైనా)|(?:ఇంకేదైనా|వేరేది|ఏదైనా) (?:పర్వాలేదు|ఇవ్వండి|సరే)',
].join('|'), 'u');
const PARTS = /[.,;!?।]+|\b(?:but|then|so|lekin|magar|kintu|toh?|kaani)\b|लेकिन|मगर|తర్వాత|కానీ/u;

/** "… nahi chahiye": the no stands behind the name. */
const REFUSED_AFTER = /^s? (?:\p{L}+ )?(?:nahi+n?|mat|vaddu|voddu)(?!\p{L})/u;

type Named = {
  /** Dishes of the message that this user cannot get, with the reason: not sold in the city, or against diet or allergens. */
  impossible: string[];
  /** Those that the user wishes for, when the message names nothing else that he can get. Another dish then needs his agreement (D164). */
  only: string[];
  /** The message names a dish or a cuisine that he can get, or clearly agrees to something else. A yes in it is then no yes to an offer. */
  open: boolean;
};

/** The model gets `impossible` as a fact, so that it says so instead of quietly taking something similar. */
export function namedDishes(message: string, profile: Profile, asked: AskedFor | null): Named {
  const rules = addRules(profile, asked);
  const here = catalog.dishes.filter((dish) => openIn.get(dish.restaurant_id) === profile.city);
  const canGet = (rows: typeof here) => rows.some((dish) => checkDish(rules, dish).allowed);
  let rest = plain(message);
  const impossible: string[] = [];
  const only: string[] = [];
  let open = false;
  for (const name of NAMES) {
    const inMessage = new RegExp(`\\b${name}s?\\b`, 'g');
    const found = [...rest.matchAll(inMessage)];
    if (!found.length) continue;
    const wished = found.some(({ index }) => !NOT_WISHED.test(rest.slice(0, index)));
    const refused = found.every(({ 0: { length }, index }) => REFUSES.test(rest.slice(0, index).replace(NO_REFUSAL, ' ').split(PARTS).at(-1)!) || REFUSED_AFTER.test(rest.slice(index + length)));
    rest = rest.replace(inMessage, ' | '); // the shorter name must not match inside the longer one
    const rows = here.filter((dish) => baseOf(dish.name).endsWith(name));
    if (canGet(rows)) {
      open ||= wished && !refused;
      continue;
    }
    impossible.push(`${name}: ${rows.length ? checkDish(rules, rows[0]!).why : `not sold in ${profile.city}`}`);
    if (wished) only.push(name);
  }
  // "Forget the rice" after the full name of a rice dish names the same dish once more.
  const same = only.map((name) => name.split(' ').at(-1));
  open ||= rest.replace(NO_REFUSAL, ' , ').replace(SMALL_NO, ' ').split(PARTS).map((part) => part.replace(/\s+/g, ' ').trim()).filter((part) => part && !REFUSES.test(part)).some((part) => AGREES.test(part)
    || KINDS.some((kind) => !same.includes(kind) && new RegExp(`\\b${kind}s?\\b`).test(part) && canGet(here.filter((dish) => baseOf(dish.name).endsWith(kind))))
    || readCuisines(part).some((cuisine) => canGet(here.filter((dish) => cuisineOf.get(dish.restaurant_id) === cuisine))));
  return { impossible, only: open ? [] : only, open };
}

/** "Under ₹500", "your 500 budget": a limit and no price. */
const A_LIMIT = /\b(?:under|below|within|less than|up ?to|limit of|budget of|max(?:imum)?) (?:your |the )?(?:limit |budget )?(?:of )?(?:₹|rs\.?)? ?\d+|(?:₹|rs\.?)? ?\d+ (?:rupees? )?(?:budget|limit|se kam)\b/gu;
/** In place of the ids when the offer fits no dish or several: then a yes to it agrees to none. */
export const UNCLEAR = 'unclear';
type Offer = { text: string; /** Dishes that Genie wanted to add at once. */ tried: string[]; /** Dishes that his searches found. */ seen: string[]; /** Limits of the user, which are no prices. */ own: number[] };

/**
 * The dishes that an answer offers in place of one that cannot be had. A yes agrees to these and to no other. Names repeat, also with
 * another price, so a name counts only when it fits one dish together with its size, its price and its kitchen. Without a known name in
 * the text, as in Hindi letters, the dish that Genie tried counts, or the one with the price in the text.
 */
export function offeredDishes({ text, tried, seen, own }: Offer, profile: Profile, asked: AskedFor | null): string[] {
  const rules = addRules(profile, asked);
  const here = catalog.dishes.filter((dish) => openIn.get(dish.restaurant_id) === profile.city && checkDish(rules, dish).allowed);
  const said = plain(text);
  // The price of the offer can be the same as a limit of the user: "… for ₹272" with a limit of 272.
  // A bare number that is no price of a dish belongs to something else, as in the name of a kitchen in Telugu letters.
  const money = withoutKitchens(text).replace(A_LIMIT, ' ');
  const sums = sumsIn(money).filter((sum) => sumsIn(money, false).includes(sum) || here.some(({ price }) => price === sum));
  const priced = (rows: Dish[]) => {
    const real = sums.filter((sum) => !own.includes(sum));
    const wanted = real.length ? real : sums.filter((sum) => rows.some(({ price }) => price === sum));
    return wanted.length ? rows.filter(({ price }) => wanted.includes(price)) : rows;
  };
  /** Takes the closer description when there is one. */
  const closer = (rows: Dish[], fits: (dish: Dish) => boolean) => { const some = rows.filter(fits); return some.length ? some : rows; };
  let rest = said;
  const offers: Dish[][] = [];
  for (const name of [...new Set(here.map((dish) => baseOf(dish.name)))].sort((a, b) => b.length - a.length)) {
    if (!rest.includes(name)) continue;
    rest = rest.replaceAll(name, ' | ');
    const sized = closer(here.filter((dish) => baseOf(dish.name) === name), (dish) => plain(dish.name) !== name && said.includes(plain(dish.name)));
    const placed = closer(priced(sized), (dish) => said.includes(kitchenOf.get(dish.restaurant_id)!));
    offers.push(closer(closer(placed, ({ id }) => seen.includes(id)), ({ id }) => tried.includes(id)));
  }
  if (!offers.length) offers.push(sums.length ? priced(here.filter(({ id }) => tried.includes(id) || seen.includes(id))) : here.filter(({ id }) => tried.includes(id)));
  const clear = offers.flatMap((rows) => (rows.length === 1 ? [rows[0]!.id] : []));
  return clear.length ? clear : [UNCLEAR];
}
