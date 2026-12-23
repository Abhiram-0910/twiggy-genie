import type { Receipt, ReceiptCheck, SearchResult } from '@/contract';
import { rupees } from './words';

type Count = SearchResult['counts'][number];

const plain = (words: string) => words.replaceAll('_', ' ');
const first = (text: string, pattern: RegExp) => text.match(pattern)?.[1];

function spiceWords(says: string): [label: string, saying: string] {
  const [, min = '0', max = '5'] = says.match(/from (\d) to (\d)/) ?? [];
  if (max === '5') return Number(min) >= 3 ? ['Spicy', 'Keeping the spicy ones.'] : [`Spice ${min}+`, `Keeping spice ${min} and more.`];
  if (min === '0') return Number(max) <= 1 ? ['Mild', 'Keeping the mild ones.'] : [`Spice 0 to ${max}`, `Keeping spice ${max} and less.`];
  return [`Spice ${min} to ${max}`, `Keeping spice ${min} to ${max}.`];
}

/** A short label for the strip and a sentence for Genie, both read from the words of the search. */
export function ruleWords({ rule, says }: Count): { label: string; saying: string } {
  const pair = (label: string, saying: string) => ({ label, saying });
  switch (rule) {
    case 'city': return pair(says, `Putting every ${says} dish on the counter.`);
    case 'open': return pair('Open now', 'Closed kitchens go first.');
    case 'diet': {
      const diet = first(says, /Diet: (\w+)/) ?? says;
      if (diet === 'nonveg') return pair('Any diet', 'No diet to keep to, so nothing leaves.');
      if (diet === 'eggetarian') return pair('Veg or egg', 'Veg and egg dishes stay.');
      return diet === 'jain' ? pair('Jain', 'Only Jain dishes stay.') : pair('Veg', 'Only veg dishes stay.');
    }
    case 'allergens': {
      const foods = first(says, /^Without (.+)$/);
      return foods ? pair(`No ${plain(foods)}`, `Anything that lists ${plain(foods).replaceAll(', ', ' or ')} is out.`)
        : pair('No allergy named', 'No allergy named, so nothing leaves.');
    }
    case 'veg_only': return pair('Veg only', 'Only veg dishes stay.');
    case 'query': return pair(`“${says}”`, `Looking for ${says}.`);
    case 'cuisine': return pair(says, `Only ${says} kitchens now.`);
    case 'spice': {
      const [label, saying] = spiceWords(says);
      return pair(label, saying);
    }
    case 'price': {
      const price = first(says, /(₹[\d,.]+)/) ?? says;
      return pair(`Up to ${price}`, `Up to ${price} a dish.`);
    }
    case 'rating': {
      const stars = first(says, /([\d.]+)$/) ?? '';
      return pair(`Rated ${stars}+`, `Only places rated ${stars} or more.`);
    }
    case 'eta': {
      const minutes = first(says, /(\d+)/) ?? '';
      return pair(`In ${minutes} min`, `And it has to arrive in ${minutes} minutes.`);
    }
  }
}

export const CHECK_NAMES: Record<ReceiptCheck['rule'], string> = {
  diet: 'Diet', allergens: 'Allergens', open: 'Kitchen', total: 'Price', eta: 'Arrival',
};

/** The result of a check in a few words. The full sentence of the server and its data stand in the fold below. */
export function shortCheck({ rule, passed, says }: ReceiptCheck, receipt: Receipt): string {
  const { total, delivery } = receipt;
  if (!passed) return says;
  const limit = first(says, /your limit of (\d+)/);
  switch (rule) {
    case 'diet': return first(says, /fits an? (\w+) diet/)?.replace('nonveg', 'no limits') ?? 'fits each diet';
    case 'allergens':
      if (says.includes('person who eats it')) return 'no avoided food listed';
      return says.startsWith('No allergen') ? 'none named' : `no ${plain(first(says, /^No dish lists ([^.]+)\./) ?? 'match')} listed`;
    case 'open': return 'open now';
    case 'total': return needsSecondYes(receipt) ? `${rupees(total)}, over` : limit ? `${rupees(total)} of your ${rupees(Number(limit))}` : rupees(total);
    case 'eta': return limit ? `${delivery.eta_minutes} of your ${limit} min` : `about ${delivery.eta_minutes} min`;
  }
}

/** The same in one sentence. A total that brings the second question says so before the yes. */
export function longCheck(check: ReceiptCheck, receipt: Receipt): string {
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
export function needsSecondYes({ total, second_question }: Receipt): string | null {
  if (!second_question.needed) return null;
  const budget = second_question.reasons.map((reason) => first(reason, /your budget of (\d+)/)).find(Boolean);
  const above = second_question.reasons.map((reason) => first(reason, /above (\d+) rupees/)).find(Boolean);
  return budget ? `${rupees(total)} is over your ${rupees(Number(budget))} budget` : `${rupees(total)} is above ${rupees(Number(above))}, so I ask twice`;
}
