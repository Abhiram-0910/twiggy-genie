import type { AskedFor } from '@/contract';
import { mergeAsked, readAsk } from '@/domain/guard';
import { readBans, takenBack } from '@/agent/bans';
import { type Limits, readLimits } from '@/agent/limits';

const smaller = (a?: number, b?: number) => (a === undefined || b === undefined ? a ?? b : Math.min(a, b));

/** "Moongfali bilkul nahi": a word between the food and the no hid the rule from the reader. Only for speech: typed messages are read as before. */
const BETWEEN = /(?<=\s)(?:bil+a?ku+l|as+alu|बिल्कुल|बिलकुल|అస(?:్స)?లు)\s+/giu;

/** The rules of the cleaned sentence and of what was really heard. Where they differ the stricter one holds. `extra`: only in what was heard. `unproved`: limits that only the cleaned sentence has. */
export function readBoth(sentence: string, words?: string): { bans: AskedFor | null; limits: Limits; extra: { bans: AskedFor | null; limits: Limits }; unproved: (keyof Limits)[] } {
  const [message, heard] = words === undefined ? [sentence, ''] : [sentence, words].map((text) => text.replace(BETWEEN, '')) as [string, string];
  const clean = { bans: readAsk(readBans(message)), limits: readLimits(message) };
  const { exclude_allergens = [], ...diet } = readBans(heard);
  // "No onion, actually onion is fine": he took it back himself, in words that code reads. The voice model has no say in it.
  const back = takenBack(heard);
  const said = { bans: readAsk({ ...diet, exclude_allergens: exclude_allergens.filter((food) => !back.includes(food)) }), limits: readLimits(heard) };
  const only = <T>(all: T[] = [], known: T[] = []) => all.filter((one) => !known.includes(one));
  const bans = said.bans && {
    diet: said.bans.diet === clean.bans?.diet ? null : said.bans.diet,
    allergens: only(said.bans.allergens, clean.bans?.allergens),
    unlabelled_allergies: only(said.bans.unlabelled_allergies, clean.bans?.unlabelled_allergies),
  };
  const lower = (name: 'max_price' | 'max_total' | 'max_eta_minutes') => {
    const value = said.limits[name];
    return value !== undefined && value !== clean.limits[name] && smaller(value, clean.limits[name]) === value ? { [name]: value } : {};
  };
  const limits: Limits = { ...lower('max_price'), ...lower('max_total'), ...lower('max_eta_minutes') };
  return {
    bans: mergeAsked(clean.bans, said.bans),
    limits: { ...clean.limits, ...limits, ...((clean.limits.whole_order || said.limits.whole_order) && { whole_order: true }) },
    extra: { bans, limits },
    unproved: words === undefined ? [] : (Object.keys(clean.limits) as (keyof Limits)[]).filter((name) => said.limits[name] === undefined),
  };
}
