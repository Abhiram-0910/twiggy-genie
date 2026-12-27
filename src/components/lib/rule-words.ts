import type { Receipt, ReceiptCheck, SearchResult } from '@/contract';
import { type Sentence, WORDS, type Words } from '@/components/words';
import { readCheaperNote } from '@/domain/cheaper';
import { CANCEL_NOTE, unlabelledFood } from '@/domain/receipt';
import { STATUS_SECONDS } from '@/contract/policy';
import { DIET_WORDS, foodList, foodName, plain, rupees } from './words';

type Count = SearchResult['counts'][number];

const first = (text: string, pattern: RegExp) => text.match(pattern)?.[1];
const DIETS: Record<string, Sentence> = { ...DIET_WORDS, eggetarian: 'Veg or egg' };

function spiceLabel(says: string, t: Words): string {
  const [, min = '0', max = '5'] = says.match(/from (\d) to (\d)/) ?? [];
  if (max === '5') return Number(min) >= 3 ? t('Spicy') : t('Spice {min}+', { min });
  return min === '0' && Number(max) <= 1 ? t('Mild') : t('Spice {min} to {max}', { min, max });
}

/** A short label for the strip, from the rule and the values in the words of the search. */
export function ruleWords({ rule, says }: Count, t = WORDS.en): { label: string } {
  const label = (() => {
    switch (rule) {
      case 'city': case 'cuisine': return says;
      case 'open': return t('Open now');
      case 'diet': return t(DIETS[first(says, /Diet: (\w+)/) ?? ''] ?? 'Veg');
      case 'allergens': {
        const foods = first(says, /^Without (.+)$/);
        return foods ? t('No {foods}', { foods: foodList(foods.split(', '), t) }) : t('No allergy named');
      }
      case 'veg_only': return t('Veg only');
      case 'query': return `“${says}”`;
      case 'spice': return spiceLabel(says, t);
      case 'price': return t('Up to {price}', { price: first(says, /(₹[\d,.]+)/) ?? says });
      case 'rating': return t('Rated {stars}+', { stars: first(says, /([\d.]+)$/) ?? '' });
      case 'eta': return t('In {minutes} min', { minutes: first(says, /(\d+)/) ?? '' });
    }
  })();
  return { label };
}

export const CHECK_NAMES: Record<ReceiptCheck['rule'], Sentence> = {
  diet: 'Diet', allergens: 'Allergens', open: 'Kitchen', total: 'Price', eta: 'Arrival',
};

// The receipt has no field for the diet, the foods and the limit of a check. They are read out of its sentence: codes and numbers only.
const dietOf = ({ says }: ReceiptCheck) => first(says, /fits an? (\w+) diet/);
const foodsOf = ({ says }: ReceiptCheck) => first(says, /^No dish lists ([a-z_, ]+)\./)?.split(', ');
const limitOf = ({ says }: ReceiptCheck) => first(says, /your limit of (\d+)/);
const perPerson = ({ says }: ReceiptCheck) => says.includes('person who eats it');

const FITS: Record<string, Sentence> = { veg: 'Fits a veg diet', jain: 'Fits a Jain diet', eggetarian: 'Fits a veg and egg diet', nonveg: 'No diet to keep to' };
const FAILED: Record<ReceiptCheck['rule'], Sentence> = {
  diet: 'Does not fit the diet', allergens: 'A dish lists something that must be avoided', open: 'The kitchen is closed', total: '{total} is over your limit', eta: 'It arrives later than your limit',
};
/** A check in Hindi or Telugu, made from its rule and its values. The English sentence of the server is never translated. */
function inWords(check: ReceiptCheck, receipt: Receipt, t: Words, short: boolean): string {
  const { rule, passed } = check;
  const [total, minutes, limit] = [rupees(receipt.total), receipt.delivery.eta_minutes, limitOf(check)];
  if (!passed) return t(FAILED[rule], { total });
  switch (rule) {
    case 'diet': {
      const diet = dietOf(check);
      return perPerson(check) || !diet ? t('Fits each person’s diet') : short ? t(DIET_WORDS[diet as keyof typeof DIET_WORDS]) : t(FITS[diet] ?? 'Fits each person’s diet');
    }
    case 'allergens': {
      if (perPerson(check)) return t(short ? 'no avoided food listed' : 'No dish lists what its eater avoids');
      const foods = foodsOf(check);
      return foods ? t(short ? 'no {foods} listed' : 'No dish lists {foods}', { foods: foodList(foods, t) }) : t(short ? 'none named' : 'You named no allergen that the data labels');
    }
    case 'open': return t(short ? 'open now' : 'The kitchen takes orders now');
    case 'total':
      if (receipt.second_question.needed) return short ? t('{total}, over', { total }) : needsSecondYes(receipt, t)!;
      return limit ? t(short ? '{total} of your {limit}' : '{total}, within your {limit}', { total, limit: rupees(Number(limit)) }) : short ? total : t('{total} for all dishes', { total });
    case 'eta': return limit ? t(short ? '{minutes} of your {limit} min' : 'About {minutes} minutes, within your {limit}', { minutes, limit }) : t(short ? 'about {minutes} min' : 'About {minutes} minutes', { minutes });
  }
}

/** The result of a check in a few words. The full sentence of the server and its data stand in the fold below. */
export function shortCheck(check: ReceiptCheck, receipt: Receipt, t = WORDS.en): string {
  if (t.language !== 'en') return inWords(check, receipt, t, true);
  const { rule, passed, says } = check;
  const { total, delivery } = receipt;
  if (!passed) return says;
  const limit = limitOf(check);
  switch (rule) {
    case 'diet': return dietOf(check)?.replace('nonveg', 'no limits') ?? 'fits each diet';
    case 'allergens':
      if (perPerson(check)) return 'no avoided food listed';
      return says.startsWith('No allergen') ? 'none named' : `no ${plain(foodsOf(check)?.join(', ') ?? 'match')} listed`;
    case 'open': return 'open now';
    case 'total': return needsSecondYes(receipt) ? `${rupees(total)}, over` : limit ? `${rupees(total)} of your ${rupees(Number(limit))}` : rupees(total);
    case 'eta': return limit ? `${delivery.eta_minutes} of your ${limit} min` : `about ${delivery.eta_minutes} min`;
  }
}

/** The same in one sentence. A total that brings the second question says so before the yes. */
export function longCheck(check: ReceiptCheck, receipt: Receipt, t = WORDS.en): string {
  if (t.language !== 'en') return inWords(check, receipt, t, false);
  const { rule, passed, says } = check;
  const limit = first(says, /your limit of (\d+)/);
  if (rule === 'total' && passed) return needsSecondYes(receipt) ?? (limit ? `${rupees(receipt.total)}, within your ${rupees(Number(limit))}` : `${rupees(receipt.total)} for all dishes`);
  if (rule === 'eta' && passed) return `About ${receipt.delivery.eta_minutes} minutes${limit ? `, within your ${limit}` : ''}`;
  const sentence = says.split('. ')[0]!.replace(/\.$/, '');
  // With ten friends the list of their rules is longer than the bill. The group page shows it person by person.
  const short = passed ? sentence.replace(/ \((?:Host|Friend \d+) .*\)$/, '') : sentence;
  return short.replace('the diet of the person who eats it', 'its eater’s diet').replace('the person who eats it avoids', 'its eater avoids').replace('a nonveg diet', 'your diet').replaceAll('tree_nut', 'tree nut');
}

/** "₹544 is over your ₹500 budget", from the reasons of the server. Null when one yes is enough. */
export function needsSecondYes({ total, second_question }: Receipt, t = WORDS.en): string | null {
  if (!second_question.needed) return null;
  const budget = second_question.reasons.map((reason) => first(reason, /your budget of (\d+)/)).find(Boolean);
  const above = second_question.reasons.map((reason) => first(reason, /above (\d+) rupees/)).find(Boolean);
  return budget ? t('{total} is over your {limit} budget', { total: rupees(total), limit: rupees(Number(budget)) }) : t('{total} is above {limit}, so I ask twice', { total: rupees(total), limit: rupees(Number(above)) });
}

/** "spice 2 instead of 4", "lists dairy", from the note about a cheaper dish. */
function differsWords(differs: string, t: Words): string {
  const spice = differs.match(/^spice (\d) instead of (\d)$/);
  if (spice) return t('spice {now} instead of {before}', { now: spice[1]!, before: spice[2]! });
  const food = first(differs, /^(?:lists|does not list) (.+)$/);
  if (food) return t(differs.startsWith('lists') ? 'lists {food}' : 'does not list {food}', { food: foodName(food, t) });
  return differs;
}

/** Why a dish stands where it stands. The parts come from the list of src/domain/ranking.ts, so a new key there needs its words in the books. */
export function whyWords(why: string, t: Words): string {
  if (t.language === 'en') return why;
  const count = first(why, /^First, because .+ of the (\d+) that fit\.$/);
  if (count) return t('First of {count} that fit: {reason}.', { count, reason: t.any(first(why, /because (.+) of the \d+ that fit\.$/)!) });
  const same = why.match(/^First of the (\d+) with the same (.+), because (.+)\.$/);
  if (same) return t('First of {count} with the same {things}: {reason}.', { count: same[1]!, things: same[2]!.split(' and ').map(t.any).join(', '), reason: t.any(same[3]!) });
  const next = first(why, /^Behind the one before, because (.+)\.$/);
  return next ? t('Behind the one before: {reason}.', { reason: t.any(next) }) : t.any(why);
}

/** "The name says dosa, the menu has none.", with the food of the name as it is written there. */
export function nameWords(note: string, t: Words): string {
  const food = first(note, /^The name says (.+), the menu has none\.$/);
  return food ? t('The name says {food}, the menu has none.', { food }) : note;
}

/** The notes of the server have no code. Some kinds are known by their fixed text, and the foods of a third by the names of the data. The rest stays English. */
export function noteWords(note: string, t: Words): string {
  if (t.language === 'en') return note;
  const food = unlabelledFood(note);
  if (food) return t('{food}: not labelled. The data does not say which dishes contain it. Ask the restaurant before you order.', { food });
  const kitchen = note.match(/^([^:]+): this kitchen also cooks with (?:it|them)\. The data says nothing about traces\.$/)?.[1];
  if (kitchen) return t('{foods}: this kitchen also cooks with it. The data says nothing about traces.', { foods: kitchen.split(', ').map((name) => foodName(name, t)).join(', ') });
  if (note === CANCEL_NOTE) return t('You can cancel at no cost until the kitchen starts to cook, about {seconds} seconds after your yes.', { seconds: STATUS_SECONDS.preparing });
  const cheaper = readCheaperNote(note);
  if (cheaper) {
    const { name, price, less, each, differs } = cheaper;
    const said = t(each ? '{name}: the same dish is also listed here for {price}, {less} less for each.' : '{name}: the same dish is also listed here for {price}, {less} less.', { name, price: rupees(price), less: rupees(less) });
    return differs.length ? `${said} ${t('It differs: {differences}.', { differences: differs.map((one) => differsWords(one, t)).join(', ') })}` : said;
  }
  return t.any(note);
}
