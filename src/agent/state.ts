import { isDeepStrictEqual } from 'node:util';
import { type AskedFor, type ChatReceipt, CUISINES, type Order, type ToolName } from '@/contract';
import { type AskedFood, mergeAsked, type Open, readAsk, stricter } from '@/domain/guard';
import { renameArguments } from '@/server/aliases';
import { foodsIn, tagged } from './bans';
import type { Report } from './complaint';
import { type Cuisine, readCuisines } from './cuisines';
import { type Language, languageSpoken } from './language';
import { type Limits, readLifted, sumsBelow } from './limits';
import { plain } from './plain';
import type { ProfileAsk } from './profile-talk';
import { dislikes, isTaste, isThing, leaveOut, looksForDish, readWishes, speaksOfHarm, takesBack, type Wish } from './requests';
import type { OpenOrder } from './which-order';
import { readBoth } from '@/voice/rules';
import type { Aloud } from '@/voice/yes';

/** What the server remembers of a conversation besides its messages. Nothing in here comes from the browser or the model. */
/** The bill as the page and the model may see it: without its id. */
export const shownBill = ({ confirmation_id: _secret, second: _asked, ...bill }: NonNullable<ChatState['receipt']>) => bill;

export type ChatState = {
  /** `second`: the question above the budget or 2,000 rupees was asked, and this is its id. */
  receipt: (ChatReceipt & { confirmation_id: string; second?: true }) | null;
  /** The receipt was shown in the last answer, which ended with the question of the code if it shall be ordered. A bare "yes" can only mean that. */
  just_shown: boolean;
  /** The last answer was a question. Then the next one must act. */
  asked: boolean;
  /** Foods and diet named so far. They stay for the whole conversation. */
  bans: AskedFor | null;
  /** `portions`: how many dishes the receipt had when the limit was first kept. */
  limits: Limits & { portions?: number };
  /** Amounts among the limits that were said as "under": exactly this much is too much. */
  below?: number[];
  /** Limits that Genie offered to loosen in the last answer, because nothing fits within them. */
  offered: ('price' | 'eta')[];
  /** Dishes that Genie offered in place of one that cannot be had, or `UNCLEAR`. A yes agrees to these only, until the user names something else. */
  instead?: string[];
  /** Allergies that the data does not label and that Genie has not asked about yet. */
  to_ask: string[];
  /** The orders that the last answer offered to cancel. */
  which_order?: OpenOrder[];
  /** What code could not place and has asked about. Until the answer it counts as if it had been named. */
  open?: Open;
  /** That question could not be asked, because another one came first. It is asked with the next answer. */
  open_waits?: boolean;
  /** Answers to that question: foods that may come, and amounts that are no limit. */
  fine?: AskedFood[];
  noted?: number[];
  /** Missing in chats from before 23 Dec, as are the two fields for cuisines. */
  language?: Language;
  /** Cuisines that the user named in this chat or agreed to. A search for any other one is Genie's own idea. */
  cuisines?: Cuisine[];
  /** The cuisines in the question that ended the last answer. */
  proposed?: Cuisine[];
  /** Wishes to the kitchen that stand at no dish yet, with the message they were said in. */
  wishes?: (Wish & { said: string })[];
  /** The last answer asked for which dish they are. */
  asks_dish?: boolean;
  /** What the user reports about a delivered order, until he has said yes to it. */
  report?: Report;
  /** The newest decision of this chat, for "I disagree". */
  case_id?: string;
  /** The last answer asked about a change of the profile. */
  profile_ask?: ProfileAsk;
  /** The bill that the live voice was given to read. Missing after every other answer. */
  aloud?: Aloud;
  /** The newest order of this chat. A yes is mostly carried out by code, so the model did not see it happen. */
  ordered?: Pick<Order, 'order_id' | 'total'> & { dishes: string[] };
};
export const NEW_CHAT: ChatState = { receipt: null, just_shown: false, asked: false, bans: null, limits: {}, offered: [], to_ask: [] };

const ALLERGY = /allerg|intoleran|एलर्जी|అలర్జీ|ఎలర్జీ/i;

const ACCEPTS = /\b(?:that'?s (?:fine|ok|okay)|that one|go with|works for me|chalega|chalegi|koi baat nahi|parledu|parvaledu)\b/;

export const accepts = (message: string, clearYes: boolean) => clearYes || ACCEPTS.test(plain(message));
/** `heard`: what was really said, when the message is the cleaned sentence of a model. Missing for a typed message, empty when no transcript came. */
export type Spoken = { heard?: string; language?: Language };
/** Both texts of a spoken message, or the one that was typed. What makes a rule looser must stand in each. */
export const textsOf = (message: string, { heard }: Spoken): string[] => (heard === undefined ? [message] : [message, heard]);

/** The user takes a limit back, in words or with a yes to an offer beyond it. */
export const lifts = (state: ChatState, message: string, clearYes: boolean, rule: 'price' | 'eta', spoken: Spoken = {}): boolean => textsOf(message, spoken).every((text) => (
  readLifted(text)[rule] || (accepts(text, clearYes) && state.offered.includes(rule))
));

/** What only the caller knows: foods that the profile avoids, foods that the kitchen is asked to leave out, and if a dish is named or in the cart. */
type Kitchen = { avoided?: string[]; on_lines?: string[]; has_dish?: boolean };

/**
 * Reads the newest message into the state. A ban is only ever added. A limit is replaced by a newer one, and falls away
 * when the user lifts it or says yes to an offer beyond it.
 */
export function hearMessage(state: ChatState, message: string, clearYes: boolean, spoken: Spoken = {}, { avoided = [], on_lines = [], has_dish = false }: Kitchen = {}): ChatState {
  const drop = (rule: 'price' | 'eta') => lifts(state, message, clearYes, rule, spoken);
  const { max_eta_minutes, ...price } = state.limits;
  const { bans: heardBans, limits: read, unproved } = readBoth(message, spoken.heard);
  const texts = textsOf(message, spoken).filter(Boolean);
  const harm = texts.some(speaksOfHarm);
  const known = [...avoided, ...(state.bans?.unlabelled_allergies ?? [])];
  // "It gives me a rash" behind "no onion": that was no dislike, so it becomes what it always was, a rule.
  const meant = harm && texts.every((text) => !foodsIn(tagged(plain(text))).length) ? [...on_lines, ...(state.wishes ?? []).filter(({ kind }) => kind === 'leave_out').map(({ about }) => about)] : [];
  const disliked = dislikes(heardBans?.unlabelled_allergies ?? [], texts).filter((food) => !known.includes(food));
  const banned = mergeAsked(heardBans && readAsk({ diet: heardBans.diet ?? undefined, exclude_allergens: [...heardBans.allergens, ...heardBans.unlabelled_allergies.filter((food) => !disliked.includes(food))] }), readAsk({ exclude_allergens: meant.filter((food) => !known.includes(food)) }));
  const others = readWishes(message).filter((wish) => (wish.kind === 'leave_out' ? isThing(wish.about) : !isTaste(wish) || (has_dish && !looksForDish(message))));
  const fresh = [...disliked.map(leaveOut), ...others].map((wish) => ({ ...wish, said: message }));
  const wishes = [...(state.wishes ?? []).filter(({ about }) => !fresh.some((wish) => wish.about === about) && !meant.includes(about) && !takesBack(message).includes(about)), ...fresh];
  // A number that only the model wrote may set a limit or make it tighter. It never raises the one that he has set.
  const raised = (name: 'max_price' | 'max_eta_minutes') => unproved.includes(name) && (state.limits[name] ?? Infinity) < read[name]!;
  const { max_eta_minutes: eta, ...sums } = read;
  const heard = { ...(!raised('max_price') && sums), ...(eta !== undefined && !raised('max_eta_minutes') && { max_eta_minutes: eta }) };
  const kept: ChatState['limits'] = {
    ...(!drop('price') && heard.max_price === undefined && price),
    ...(!drop('eta') && max_eta_minutes !== undefined && { max_eta_minutes }),
  };
  const rules = { bans: mergeAsked(state.bans, banned), limits: { ...kept, ...heard } };
  const unlabelled = meant.length || textsOf(message, spoken).some((text) => ALLERGY.test(text)) ? banned?.unlabelled_allergies ?? [] : [];
  const to_ask = [...new Set([...(state.to_ask ?? []), ...unlabelled.filter((food) => !state.bans?.unlabelled_allergies.includes(food))])];
  const prices = [rules.limits.max_price, rules.limits.max_total];
  const below = (heard.max_price === undefined ? state.below ?? [] : textsOf(message, spoken).flatMap(sumsBelow)).filter((sum, i, all) => prices.includes(sum) && all.indexOf(sum) === i);
  // A receipt from before a new rule was never checked against it, so a yes to it no longer counts.
  const same = below.every((sum) => state.below?.includes(sum)) && isDeepStrictEqual(rules, { bans: mergeAsked(state.bans, state.bans), limits: state.limits });
  const language = languageSpoken(message, spoken, state.language);
  // shortcut: "the first one" does not choose a cuisine and leaves the search wider, read it when users answer like that.
  const chosen = accepts(message, clearYes) && state.asked && state.proposed?.length === 1 ? state.proposed : [];
  const cuisines = [...new Set([...(state.cuisines ?? []), ...readCuisines(message), ...chosen])];
  return { ...state, ...rules, below: below.length ? below : undefined, to_ask, language, cuisines, wishes, receipt: same && !fresh.length ? state.receipt : null };
}

/** The price limit was for a smaller order. When the user asks for more dishes later, only a limit on the whole order stays. */
export const totalLimit = ({ max_total, whole_order, portions }: ChatState['limits'], items: number) => (
  whole_order || portions === undefined || items <= portions ? max_total : undefined
);

/**
 * Adds what the user said and the model left out. The stricter value wins, so this can never loosen a rule of the user.
 * Only a cuisine that nobody named is taken away, because it hides dishes that fit. `wished`: the one that the newest message names takes its place.
 * `sort`: "the cheapest" is a word of the user too, and only the server sees all dishes that it is chosen from.
 */
export function tighten(tool: ToolName, given: Record<string, unknown>, state: ChatState, itemsInCart: number, wished?: Cuisine, sort?: string) {
  const args = renameArguments(tool, given);
  const added: string[] = [];
  const set = (name: string, value: unknown) => { args[name] = value; added.push(name); };
  const cap = (name: string, limit: number | undefined) => {
    if (limit !== undefined && !(typeof args[name] === 'number' && args[name] <= limit)) set(name, limit);
  };
  const { bans, limits, open } = state;
  // Only the search: a rule in the call of another tool would go on the cart for good.
  if (tool === 'search_restaurants' && open?.allergens.length) set('exclude_allergens', [...(Array.isArray(args.exclude_allergens) ? args.exclude_allergens : []), ...open.allergens]);
  if (bans && (tool === 'search_restaurants' || tool === 'add_to_cart' || tool === 'preview_order')) {
    const words = Array.isArray(args.exclude_allergens) ? args.exclude_allergens.filter((word) => typeof word === 'string') : [];
    const own = readAsk({ exclude_allergens: words });
    const missing = [
      ...bans.allergens.filter((food) => !own?.allergens.includes(food)),
      ...bans.unlabelled_allergies.filter((food) => !own?.unlabelled_allergies.includes(food)),
    ];
    if (missing.length) set('exclude_allergens', [...words, ...missing]);
    const diet = args.diet === 'veg' || args.diet === 'jain' || args.diet === 'eggetarian' ? args.diet : 'nonveg';
    if (bans.diet && stricter(diet, bans.diet) !== diet) set('diet', bans.diet);
  }
  if (tool === 'search_restaurants') {
    const named = (state.cuisines ?? []).map((cuisine) => cuisine.toLowerCase());
    const unnamed = (value: unknown) => typeof value === 'string' && !named.includes(value.trim().toLowerCase());
    if (unnamed(args.cuisine)) {
      if (wished) set('cuisine', wished);
      else delete args.cuisine;
    }
    // The query finds cuisines too, so the name of one there does the same.
    if (unnamed(args.query) && CUISINES.some((cuisine) => cuisine.toLowerCase() === String(args.query).trim().toLowerCase())) delete args.query;
    cap('max_price', limits.max_price);
    if (sort && args.sort !== sort) set('sort', sort);
  }
  if (tool === 'preview_order') cap('max_total', totalLimit(limits, itemsInCart));
  if (tool === 'search_restaurants' || tool === 'preview_order') cap('max_eta_minutes', limits.max_eta_minutes);
  return { args, added };
}
