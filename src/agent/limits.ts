import { plain } from './plain';
import { hundredsInDigits } from './quantity';

export type Limits = {
  /** Rupees for one dish, always. */
  max_price?: number;
  /** Rupees for the whole order. Missing when the user said "each". */
  max_total?: number;
  /** "300 in total", "my budget is 300": holds also when the user later adds more. */
  whole_order?: boolean;
  max_eta_minutes?: number;
};

const RUPEES = '(?:₹|rs\\.?|inr|rupees?|rupaye|rupay|rupaiye|rupayalu|bucks|रुपये|रुपए|रूपये|रु\\.?|రూపాయల?లు?|రూ\\.?)';
const MINUTES = '(?:-| )?(?:minutes?|mins?|minat|nimishaa?l\\w*|मिनट|నిమిషా[\\p{L}\\p{M}]*)';
const NUMBER = '(\\d+(?:\\.\\d+)?)';
/** What a number may count besides rupees. */
const UNITS = `(?:${MINUTES}|-?(?:hours?|hrs?|ghant)|(?:k?cal(?:orie)?s?|kilocalories?|kilomet(?:er|re)s?|kms?|met(?:er|re)s?|grams?|gms?|g|ml)\\b)`;
const BEFORE = "(?:under|below|less than|lower than|cheaper than|within|max(?:imum)?|up ?to|at most|no more than|not more than|not over|not above|nothing (?:over|above|more than)|not exceeding|budget|limit|<=?)(?: is| of|:| to| around| about)*";
const AFTER = '(?:se kam|se niche|ke andar|ke under|tak|se zyada nahi|se jyada nahi|max(?:imum)?|or less|or below|or under|budget|limit|lopu|lopala|kante takkuva|से कम|के अंदर|तक|లోపు|లోపల|కంటే తక్కువ)';
/** Below this a bare number after "under" may just as well mean minutes or pieces. */
const CLEARLY_MONEY = 60;

const PIECE = '(?:person|head|plate|dish|piece|portion|serving|item)';
const PER_PIECE = `(?: ?(?:/|per|an?|each|every) ?${PIECE}?)?`;

function readMoney(text: string): number[] {
  const found: number[] = [];
  const keep = (value: string | undefined, sure: boolean) => { if (value && (sure || Number(value) >= CLEARLY_MONEY)) found.push(Number(value)); };
  const noTime = `(?!\\d|\\.\\d| ?${UNITS})`;
  for (const [, mark, value, unit] of text.matchAll(new RegExp(`${BEFORE} ?(${RUPEES})? ?${NUMBER}${noTime} ?(${RUPEES})?`, 'gu'))) keep(value, Boolean(mark ?? unit));
  for (const [, mark, value, unit] of text.matchAll(new RegExp(`(${RUPEES})? ?${NUMBER}${noTime} ?(${RUPEES})?${PER_PIECE} ?${AFTER}`, 'gu'))) keep(value, Boolean(mark ?? unit));
  return found;
}

/** "Under 200 per portion", "200/plate", "200 rupees a piece". "A dish under 200" names no price for each. */
const EACH = new RegExp(`\\b(?:each|apiece)\\b|(?:\\b(?:per|every|har|prati) |/ ?|\\d ?${RUPEES}? an? )${PIECE}\\b`, 'u');

function readMinutes(text: string): number | undefined {
  const found: number[] = [];
  for (const match of text.matchAll(new RegExp(`${NUMBER}${MINUTES}(?! (?:ago|later|baad|बाद))`, 'gu'))) found.push(Number(match[1]));
  for (const match of text.matchAll(/(\d+(?:\.\d+)?) ?(?:hours?|hrs?|ghant[ae]|घंटे)/gu)) found.push(Number(match[1]) * 60);
  if (/half (?:an )?hour|aadh[ae] ghant[ae]|आधे घंटे|ara ?ganta|అరగంట/u.test(text)) found.push(30);
  else if (/(?:an|one|ek|एक) (?:hour|ghant[ae]|घंटे)|oka ganta|గంటలో/u.test(text)) found.push(60);
  return found.length ? Math.min(...found) : undefined;
}

const WHOLE = /\b(?:total|in all|altogether|overall|whole order|budget|sab mila(?:kar|ke)?)\b/;

/** "500 total" beside a price for each dish. Alone it may be anything. */
const IN_TOTAL = new RegExp(`(?<![\\d.])${NUMBER}(?: ?${RUPEES})? (?:in total|total|in all|altogether|overall)\\b(?! ?${UNITS})`, 'gu');

/**
 * The limit for the whole order beside a price for each dish. Every "each" or "per plate" marks the price that stands nearest to it. Of the
 * others the one next to "total" or "budget" is for the order, and without such a word one that is higher than the marked prices.
 */
function orderSum(text: string, sums: number[]): number | undefined {
  // Behind a comma or "and" stands another thought: "budget 500, per dish under 200".
  const gap = (a: RegExpExecArray, b: RegExpExecArray) => {
    const [first, second] = a.index < b.index ? [a, b] : [b, a];
    const between = text.slice(first.index + first[0].length, second.index);
    return between.length + (/[,;]|(?<!rs|रु|రూ)\.|\b(?:and|but|aur)\b/.test(between) ? 50 : 0);
  };
  const nearest = (word: RegExpExecArray, places: RegExpExecArray[]) => places.reduce((best, place) => (gap(word, place) < gap(word, best) ? place : best));
  const prices = [...text.matchAll(/\d+(?:\.\d+)?/g)].filter(([value]) => sums.includes(Number(value)));
  if (!prices.length) return undefined;
  const marked = [...text.matchAll(new RegExp(EACH, 'gu'))].map((word) => nearest(word, prices));
  const open = prices.filter((price) => !marked.includes(price));
  const words = [...text.matchAll(new RegExp(WHOLE, 'gu'))];
  if (!open.length) return undefined;
  if (words.length) return Number(words.map((word) => nearest(word, open)).reduce((best, price) => (Number(price[0]) > Number(best[0]) ? price : best))[0]);
  const highest = Math.max(...open.map(([value]) => Number(value)));
  return highest > Math.max(...marked.map(([value]) => Number(value))) ? highest : undefined;
}

/** Every amount that a word like "under", "max" or "total" in this message makes a limit, also the ones that a stricter one beside them replaces. */
export function limitSums(message: string): number[] {
  const text = hundredsInDigits(plain(message.replace(/\n/g, ' ')));
  return [...readMoney(text), ...(EACH.test(text) ? [...text.matchAll(IN_TOTAL)].map(([, sum]) => Number(sum)) : [])];
}

const BELOW = [
  new RegExp(`(?<!(?:not|or) )(?:under|below|less than|lower than|cheaper than|<(?!=))(?: is| of|:| around| about)* ?${RUPEES}? ?${NUMBER}`, 'gu'),
  new RegExp(`${NUMBER} ?${RUPEES}?${PER_PIECE} ?(?:se kam|se niche|ke under|kante takkuva|से कम|కంటే తక్కువ)`, 'gu'),
];
/** Amounts that the message says as "under" or "less than". "Up to", "at most", "within" and "budget" include their amount. */
export function sumsBelow(message: string): number[] {
  const text = hundredsInDigits(plain(message.replace(/\n/g, ' ')));
  return [...new Set(BELOW.flatMap((words) => [...text.matchAll(words)].map(([, sum]) => Number(sum))))];
}

/** Price and time limits in one message, only where the words are clear. "over 300" and "a table for 4" give nothing. */
export function readLimits(message: string): Limits {
  const text = hundredsInDigits(plain(message.replace(/\n/g, ' ')));
  const each = EACH.test(text);
  const clear = readMoney(text);
  const totals = each && clear.length ? [...text.matchAll(IN_TOTAL)].map(([, sum]) => Number(sum)).filter((sum) => sum > Math.min(...clear)) : [];
  const money = clear.length ? Math.min(...clear) : undefined;
  const max_total = each ? orderSum(text, [...clear, ...totals]) : money;
  const minutes = readMinutes(text);
  return {
    // Said for each dish alone, there is no limit for the order. One dish can never cost more than the whole order.
    ...(money && { max_price: money, ...(max_total && { max_total }), ...(WHOLE.test(text) && { whole_order: true }) }),
    ...(minutes && { max_eta_minutes: minutes }),
  };
}

const RAISES = /\b(?:raise|increase|change|set|make|lower|reduce|bump|extend|update|badha\w*|kam|penchu|penchandi|tagginchu)\b|बढ़ा|बदल|कम कर|పెంచ|మార్చ|తగ్గించ/u;
const OWN_LIMIT = /\b(?:budget|limit)\b|बजट|सीमा|बजेट|బడ్జెట్|పరిమితి/u;
/** "Raise my budget to 400": he speaks about the limit itself, so he hears what became of it. */
export const changesLimit = (message: string) => { const text = plain(message); return RAISES.test(text) && OWN_LIMIT.test(text); };

const NO_TIME_LIMIT = /\b(?:no (?:rush|hurry)|take your time|any ?time is|time (?:is not|isn't|doesn't|does not) matter|jaldi nahi)\b/;
const NO_PRICE_LIMIT = /\b(?:any price|no (?:price |budget )?limit|(?:price|money|budget) (?:is not|isn't|doesn't|does not|no) (?:matter|a problem|an issue|bar))\b/;

/** What the user takes back in plain words. */
export function readLifted(message: string): { price: boolean; eta: boolean } {
  const text = hundredsInDigits(plain(message.replace(/\n/g, ' ')));
  return { price: NO_PRICE_LIMIT.test(text), eta: NO_TIME_LIMIT.test(text) };
}
