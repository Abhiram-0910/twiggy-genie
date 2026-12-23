import { isDeepStrictEqual } from 'node:util';
import type { AskedFor, ChatReceipt, Order, ToolName } from '@/contract';
import { mergeAsked, readAsk, stricter } from '@/domain/guard';
import { renameArguments } from '@/server/aliases';
import { readBans } from './bans';
import { type Language, languageOf } from './language';
import { type Limits, readLifted, readLimits } from './limits';

/** What the server remembers of a conversation besides its messages. Nothing in here comes from the browser or the model. */
export type ChatState = {
  receipt: (ChatReceipt & { confirmation_id: string }) | null;
  /** The receipt was shown in the last answer, so a bare "yes" can only mean this receipt. */
  just_shown: boolean;
  /** The last answer was a question. Then the next one must act. */
  asked: boolean;
  /** Foods and diet named so far. They stay for the whole conversation. */
  bans: AskedFor | null;
  /** `portions`: how many dishes the receipt had when the limit was first kept. */
  limits: Limits & { portions?: number };
  /** Limits that Genie offered to loosen in the last answer, because nothing fits within them. */
  offered: ('price' | 'eta')[];
  /** Allergies that the data does not label and that Genie has not asked about yet. */
  to_ask: string[];
  /** Missing in chats from before 23 Dec. */
  language?: Language;
  /** The newest order of this chat. A yes is mostly carried out by code, so the model did not see it happen. */
  ordered?: Pick<Order, 'order_id' | 'total'> & { dishes: string[] };
};
export const NEW_CHAT: ChatState = { receipt: null, just_shown: false, asked: false, bans: null, limits: {}, offered: [], to_ask: [] };

const ALLERGY = /allerg|intoleran|एलर्जी|అలర్జీ|ఎలర్జీ/i;

const ACCEPTS = /\b(?:that'?s (?:fine|ok|okay)|that one|go with|works for me|chalega|chalegi|koi baat nahi|parledu|parvaledu)\b/;

/**
 * Reads the newest message into the state. A ban is only ever added. A limit is replaced by a newer one, and falls away
 * when the user lifts it or says yes to an offer beyond it.
 */
export function hearMessage(state: ChatState, message: string, clearYes: boolean): ChatState {
  const lifted = readLifted(message);
  const accepts = clearYes || ACCEPTS.test(message.toLowerCase().replace(/’/g, "'"));
  const drop = (rule: 'price' | 'eta') => lifted[rule] || (accepts && state.offered.includes(rule));
  const { max_eta_minutes, ...price } = state.limits;
  const heard = readLimits(message);
  const kept: ChatState['limits'] = {
    ...(!drop('price') && heard.max_price === undefined && price),
    ...(!drop('eta') && max_eta_minutes !== undefined && { max_eta_minutes }),
  };
  const banned = readAsk(readBans(message));
  const rules = { bans: mergeAsked(state.bans, banned), limits: { ...kept, ...heard } };
  const unlabelled = ALLERGY.test(message) ? banned?.unlabelled_allergies ?? [] : [];
  const to_ask = [...new Set([...(state.to_ask ?? []), ...unlabelled.filter((food) => !state.bans?.unlabelled_allergies.includes(food))])];
  // A receipt from before a new rule was never checked against it, so a yes to it no longer counts.
  const same = isDeepStrictEqual(rules, { bans: mergeAsked(state.bans, state.bans), limits: state.limits });
  const language = languageOf(message, state.language);
  return { ...state, ...rules, to_ask, language, receipt: same ? state.receipt : null };
}

/** The price limit was for a smaller order. When the user asks for more dishes later, only a limit on the whole order stays. */
export const totalLimit = ({ max_total, whole_order, portions }: ChatState['limits'], items: number) => (
  whole_order || portions === undefined || items <= portions ? max_total : undefined
);

/** Adds what the user said and the model left out. The stricter value wins, so this can never loosen a call. */
export function tighten(tool: ToolName, given: Record<string, unknown>, state: ChatState, itemsInCart: number) {
  const args = renameArguments(tool, given);
  const added: string[] = [];
  const set = (name: string, value: unknown) => { args[name] = value; added.push(name); };
  const cap = (name: string, limit: number | undefined) => {
    if (limit !== undefined && !(typeof args[name] === 'number' && args[name] <= limit)) set(name, limit);
  };
  const { bans, limits } = state;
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
  if (tool === 'search_restaurants') cap('max_price', limits.max_price);
  if (tool === 'preview_order') cap('max_total', totalLimit(limits, itemsInCart));
  if (tool === 'search_restaurants' || tool === 'preview_order') cap('max_eta_minutes', limits.max_eta_minutes);
  return { args, added };
}
