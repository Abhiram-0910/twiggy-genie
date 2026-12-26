import type { ModelMessage } from 'ai';
import type { Cart, Profile } from '@/contract';
import { type AskedFood, mergeAsked, type Open, parseAllergies } from '@/domain/guard';
import { allergensOf, foodsIn, readBans, tagged } from './bans';
import { holdsYes, isClearYes, onlyKnown, wordsOf } from './clear-yes';
import { numbersOf } from './keeps-bill';
import { limitSums, readLifted, readLimits } from './limits';
import { plain } from './plain';
import { LANGUAGES, safetyQuestion } from './sentences';
import type { ChatState } from './state';
import { isPlainOrder, unplacedFoods, unplacedSums } from './unplaced';

/** What an answer to the question about safety settles. What it does not settle stays open, and open is as strict as a yes. */
export type Answer = {
  /** Foods to leave out from now on. */
  out: AskedFood[];
  /** Foods that may come. Not asked again in this chat. */
  fine: AskedFood[];
  /** The most for the whole order. */
  most?: number;
  /** An amount that is no limit. */
  noted: number[];
};

const same = (text: string) => plain(text).replace(/[.!,।]/g, '').replace(/\s+/g, ' ').trim();

/** The buttons, in whichever language the question stood. Their order is fixed in `safety`. */
function tapped(open: Open, message: string): { food?: boolean; sum?: boolean } | undefined {
  const kind = open.allergens.length && open.sums.length ? 'both' : open.sums.length ? 'sum' : 'food';
  for (const language of LANGUAGES) {
    const at = safetyQuestion(open, language).options.findIndex((option) => same(option) === same(message));
    if (at >= 0) return kind === 'both' ? { food: at === 0 || at === 1, sum: at === 0 || at === 2 } : { [kind]: at === 0 };
  }
  return undefined;
}

const NOES = ['no', 'nope', 'nah', 'no no', 'nahi', 'nahin', 'nahi nahi', 'ji nahi', 'नहीं', 'नही', 'जी नहीं', 'ledu', 'kaadu', 'kadu', 'లేదు', 'కాదు'];
/** Behind a no these say once more that it may come. "It's fine" alone can mean both, so it answers nothing. */
const MAY_COME = ["it's fine", 'its fine', 'it is fine', "that's fine", 'thats fine', 'fine', "it's ok", 'its ok', "it's okay", 'its okay', 'ok', 'okay', 'no problem', 'not needed', 'no need',
  "don't leave it out", 'dont leave it out', 'i can eat it', 'i can have it', 'i eat it', 'keep it', 'thanks', 'thank you', 'please', 'genie',
  'chalega', 'chalegi', 'koi baat nahi', 'koi dikkat nahi', 'theek hai', 'zaroorat nahi', 'चलेगा', 'चलेगी', 'कोई बात नहीं', 'कोई दिक्कत नहीं', 'ठीक है', 'ज़रूरत नहीं', 'जरूरत नहीं',
  'parvaledu', 'parledu', 'పర్వాలేదు', 'ఫర్వాలేదు', 'అవసరం లేదు', 'avasaram ledu', '@fine'];
const A_NO = new Set([...NOES, ...MAY_COME, '@fine']);
const FOOD_IS_FINE = /@(\w+) (?:(?:is|are|bhi|to|toh) )?(?:fine|ok|okay|allowed|no problem|chalega|chalegi|चलेगा|चलेगी|parvaledu|పర్వాలేదు)(?![\p{L}\p{M}])|(?<!\p{L})i can (?:have|eat|drink) @(\w+)/gu;
const LEAVE_OUT = /(?<!\p{L}|(?:don't|dont|not|no need to) )(?:(?:leave|keep) (?:(?:it|them|that|those|everything|all) )*out|(?:avoid|skip|exclude|remove) (?:it|them|that|those|all)|chhod do|hata do|mat (?:daalo|dalo|do)|छोड़ दो|हटा दो|मत (?:डालो|दो)|vadileyandi|vadileyi|వదిలేయండి|వదిలేయి|వేయకండి)(?!\p{L})/u;

const YES = 'yes', NO = 'no';
/** Yes is read widely, because it is the strict side. A no must be clear to its last word, and what follows it may only be an order. */
function foodAnswer(message: string, allergens: AskedFood[]): typeof YES | typeof NO | undefined {
  const text = wordsOf(message);
  if (isClearYes(message) || holdsYes(message) || LEAVE_OUT.test(text)) return YES;
  let named = true;
  const calm = tagged(plain(message)).replace(FOOD_IS_FINE, (_, a: string | undefined, b: string | undefined) => {
    const found = allergensOf((a ?? b)!);
    if (!found.length || !found.every((one) => allergens.includes(one))) named = false;
    return ' @fine ';
  });
  if (!named) return undefined;
  const clear = (words: string) => onlyKnown(words, A_NO) && (/@fine/.test(words) || words.split(' ').some((word) => NOES.includes(word)));
  if (clear(calm.replace(/[.,!।\s]+/gu, ' ').trim())) return NO;
  // "No, it's fine. Add the paneer tikka": first the longest clear no, then a plain order.
  const parts = calm.split(/(?<=[.,!।])\s*/u);
  for (let end = parts.length - 1; end > 0; end -= 1) {
    if (!clear(parts.slice(0, end).join(' ').replace(/[.,!।\s]+/gu, ' ').trim())) continue;
    const rest = parts.slice(end).join(' ');
    const settled = isPlainOrder(rest) && !unplacedFoods(rest, { held: [], last: 'avoid' }).some((one) => allergens.includes(one));
    return settled ? NO : undefined;
  }
  return undefined;
}

/** Reads the answer to an open question. `texts`: both texts of a spoken message, or the one that was typed. One yes is enough, a no must stand in each. */
export function answerOf(open: Open, texts: string[], unseen = false): Answer {
  const { allergens, sums } = open;
  const both = allergens.length > 0 && sums.length > 0;
  const sum = Math.min(...sums);
  const food: (typeof YES | typeof NO | undefined)[] = [];
  const money: (typeof YES | typeof NO | undefined)[] = [];
  for (const text of texts) {
    const tap = tapped(open, text);
    if (tap) {
      food.push(tap.food === undefined ? undefined : tap.food ? YES : NO);
      money.push(tap.sum === undefined ? undefined : tap.sum ? YES : NO);
      continue;
    }
    const says = allergens.length ? foodAnswer(text, allergens) : undefined;
    // A bare "no" to two questions at once is too little to let a food in.
    food.push(both && says === NO && !foodsIn(tagged(plain(text))).length ? undefined : says);
    const words = wordsOf(text);
    money.push(isClearYes(text) || holdsYes(text) ? YES : NOES.some((no) => `${words} `.startsWith(`${no} `)) ? NO : undefined);
  }
  const verdict = (all: (typeof YES | typeof NO | undefined)[]) => (all.includes(YES) ? YES : all.every((one) => one === NO) ? NO : undefined);
  // A rule in the usual words settles it too: "no dairy", "under 400 in total", "any price is fine".
  const ruled = texts.flatMap((text) => (readBans(text).exclude_allergens ?? []).flatMap((one) => allergensOf(one)));
  const limited = texts.some((text) => readLimits(text).max_total !== undefined || limitSums(text).some((one) => sums.includes(one))) || texts.every((text) => readLifted(text).price);
  const [eats, pays] = unseen ? [] : [verdict(food), sums.length ? verdict(money) : undefined];
  return {
    out: eats === YES ? allergens : allergens.filter((one) => ruled.includes(one)),
    fine: eats === NO ? allergens.filter((one) => !ruled.includes(one)) : [],
    ...(pays === YES && { most: Math.min(sum, ...texts.map((text) => readLimits(text).max_total ?? sum)) }),
    noted: limited ? sums : pays ? [sum] : [],
  };
}

const less = <T>(all: T[], gone: T[]) => [...new Set(all)].filter((one) => !gone.includes(one));
type Seen = { profile: Profile; cart: Cart; messages: ModelMessage[] };

const textOf = ({ content }: ModelMessage) => (typeof content === 'string' ? content : JSON.stringify(content));
/** Every number that the page shows or Genie said. "₹272?" then means a price and no limit. */
function pageNumbers(state: ChatState, { profile, cart, messages }: Seen): number[] {
  const told = messages.filter(({ role }) => role !== 'user').flatMap((message) => textOf(message).match(/(?<![\w.])\d+(?!\w)/g) ?? []).map(Number);
  const { max_price, max_total } = state.limits;
  return [...told, ...numbersOf(state.receipt?.receipt), ...cart.items.flatMap((line) => [line.unit_price, line.line_total]), cart.total, profile.budget, max_price, max_total]
    .filter((number) => typeof number === 'number');
}

/**
 * Takes the answer to the open question into the state and looks for what code cannot place in the newest message. `state`: with the message
 * read into it. `open`: from before, of this chat or of the cart. `ask`: the question comes now, before anything else.
 * `unseen`: he has not been asked yet, because another question came first. His yes or no belongs to that one, and only a rule in the usual words settles this.
 */
export function settle(state: ChatState, open: Open | null, texts: string[], seen: Seen, unseen = false): { state: ChatState; ask: boolean } {
  const { out, fine, most, noted } = open ? answerOf(open, texts, unseen) : { out: [], fine: [], most: undefined, noted: [] };
  const answered = out.length + fine.length + noted.length > 0;
  const bans = out.length ? mergeAsked(state.bans, { diet: null, ...parseAllergies(out) }) : state.bans;
  const { limits } = state;
  const next: ChatState = {
    ...state, bans,
    limits: most === undefined ? state.limits : { ...limits, max_price: limits.max_price ?? most, max_total: most, whole_order: true, portions: undefined },
    fine: less([...(state.fine ?? []), ...fine], []), noted: less([...(state.noted ?? []), ...noted], []),
    // The answer went to the question of code, so the model has not asked yet.
    asked: answered ? false : state.asked,
  };
  const unlabelled = [...seen.profile.unlabelled_allergies, ...(bans?.unlabelled_allergies ?? [])].flatMap((name) => foodsIn(tagged(plain(name))).flatMap(allergensOf));
  const held = [...seen.profile.allergens, ...(bans?.allergens ?? []), ...unlabelled, ...next.fine!];
  const last = seen.messages.findLast(({ role }) => role === 'assistant');
  const still: Open = {
    allergens: less(open?.allergens ?? [], held),
    sums: less(open?.sums ?? [], next.noted!).filter((sum) => most === undefined || sum < most),
  };
  const prices = [...pageNumbers(next, seen), ...next.noted!];
  const found: Open = {
    allergens: less(texts.flatMap((text) => unplacedFoods(text, { held, last: last && textOf(last), cart: seen.cart })), held),
    sums: less(texts.flatMap((text) => unplacedSums(text, next.limits, prices, seen.cart.total)), next.noted!),
  };
  const now: Open = { allergens: less([...still.allergens, ...found.allergens], []), sums: less([...still.sums, ...found.sums], []) };
  const isOpen = now.allergens.length + now.sums.length > 0;
  const isNew = less(found.allergens, still.allergens).length + less(found.sums, still.sums).length > 0;
  // "It's fine" says neither yes nor no. A wish or a question goes on to Genie, and the question of code comes back when it matters.
  const unclear = state.asked && !answered && texts.every((text) => !text.includes('?') && text.trim().split(/\s+/).length <= 5 && !isPlainOrder(text));
  const ask = isOpen && (isNew || answered || unclear || (open !== null && !state.open));
  return { state: { ...next, open: isOpen ? now : undefined, ...((isNew || answered) && { receipt: null }) }, ask };
}
