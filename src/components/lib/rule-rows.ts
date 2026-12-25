import { readBans } from '@/agent/bans';
import { readLimits } from '@/agent/limits';
import type { AskedFor, ChatRules, Profile } from '@/contract';
import { addRules, mergeAsked, readAsk } from '@/domain/guard';
import type { IconName } from '@/components/parts/Icon';
import { WORDS } from '@/components/words';
import { DIET_WORDS, foodList, rupees } from './words';

export type RuleRow = { id: string; icon: IconName; name: string; value: string; on: boolean };
type Facts = {
  profile: Profile | null;
  /** From the cart: what was asked for in this order. */
  asked: AskedFor | null;
  /** What Genie used in the last answer. It wins over everything the page knows by itself. */
  fromGenie: ChatRules | null;
  typed: string;
  askAgainAbove: number;
};

/** The sentence as a search, read by the same two functions as on the server. */
export function askOf(text: string) {
  const { max_price, max_eta_minutes } = readLimits(text);
  return { ...readBans(text), ...(max_price && { max_price }), ...(max_eta_minutes && { max_eta_minutes }) };
}

/** What was named in the talk, as a request to the server takes it. */
export const asInput = (asked: AskedFor | null) => ({
  ...(asked?.diet && { diet: asked.diet }),
  ...(asked && asked.allergens.length + asked.unlabelled_allergies.length > 0 && { exclude_allergens: [...asked.allergens, ...asked.unlabelled_allergies] }),
});

/** The five rules that every dish has to pass, in words. */
export function ruleRows({ profile, asked, fromGenie, typed, askAgainAbove }: Facts, t = WORDS.en): RuleRow[] {
  const said = mergeAsked(fromGenie?.asked_for ?? asked, readAsk(readBans(typed)));
  const own = profile && addRules(profile, said);
  const typedLimits = readLimits(typed);
  const limits = { ...fromGenie?.limits, ...typedLimits };
  const avoid = own ? [...own.allergens, ...own.unlabelled_allergies] : [...(said?.allergens ?? []), ...(said?.unlabelled_allergies ?? [])];
  const diet = own?.diet ?? said?.diet ?? 'nonveg';
  const price = limits.max_total ? t('Up to {price}', { price: rupees(limits.max_total) }) : limits.max_price ? t('Up to {price} a dish', { price: rupees(limits.max_price) })
    : t('Ask me again above {price}', { price: rupees(Math.min(own?.budget ?? askAgainAbove, askAgainAbove)) });
  return [
    { id: 'city', icon: 'pin', name: t('City'), value: own?.city ?? t('Not chosen yet'), on: Boolean(own) },
    { id: 'diet', icon: 'leaf', name: t('Diet'), value: t(DIET_WORDS[diet]), on: diet !== 'nonveg' },
    { id: 'avoid', icon: 'stop', name: t('Avoid'), value: avoid.length ? t('No {foods}', { foods: foodList(avoid, t) }) : t('Nothing to avoid'), on: avoid.length > 0 },
    { id: 'price', icon: 'rupee', name: t('Price'), value: price, on: Boolean(limits.max_total ?? limits.max_price ?? own?.budget) },
    { id: 'time', icon: 'clock', name: t('Arrival'), value: limits.max_eta_minutes ? t('Within {minutes} minutes', { minutes: limits.max_eta_minutes }) : t('Any time'), on: Boolean(limits.max_eta_minutes) },
  ];
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const hasWords = (text: string, words: string) => text.toLowerCase().includes(words.toLowerCase());
/** A chip puts its words at the end of the sentence, or takes them out again. */
export function toggleWords(text: string, words: string): string {
  if (hasWords(text, words)) return text.replace(new RegExp(`,?\\s*${escape(words)}`, 'i'), '').replace(/^[,\s]+/, '');
  const before = text.trim().replace(/,$/, '');
  return before ? `${before}, ${words}` : words.charAt(0).toUpperCase() + words.slice(1);
}
