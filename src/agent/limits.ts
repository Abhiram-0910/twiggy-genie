import { plain } from './plain';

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
const BEFORE = "(?:under|below|less than|lower than|cheaper than|within|max(?:imum)?|up ?to|at most|no more than|not more than|not over|not above|nothing (?:over|above|more than)|not exceeding|budget|limit|<=?)(?: is| of|:| around| about)*";
const AFTER = '(?:se kam|se niche|ke andar|ke under|tak|se zyada nahi|se jyada nahi|max(?:imum)?|or less|or below|or under|budget|limit|lopu|lopala|kante takkuva|से कम|के अंदर|तक|లోపు|లోపల|కంటే తక్కువ)';
/** Below this a bare number after "under" may just as well mean minutes or pieces. */
const CLEARLY_MONEY = 60;

const PIECE = '(?:person|head|plate|dish|piece|portion|serving|item)';
const PER_PIECE = `(?: ?(?:/|per|an?|each|every) ?${PIECE}?)?`;

function readMoney(text: string): number[] {
  const found: number[] = [];
  const keep = (value: string | undefined, sure: boolean) => { if (value && (sure || Number(value) >= CLEARLY_MONEY)) found.push(Number(value)); };
  const noTime = `(?!\\d|\\.\\d|${MINUTES}|(?:-| )?(?:hours?|hrs?|ghant))`;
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

/** Price and time limits in one message, only where the words are clear. "over 300" and "a table for 4" give nothing. */
export function readLimits(message: string): Limits {
  const text = plain(message.replace(/\n/g, ' '));
  const sums = readMoney(text);
  const money = sums.length ? Math.min(...sums) : undefined;
  const minutes = readMinutes(text);
  const each = EACH.test(text);
  const whole = /\b(?:total|in all|altogether|overall|budget|sab mila(?:kar|ke)?)\b/.test(text);
  return {
    // "Budget 500 in total, under 200 each": the higher one is for the whole order.
    ...(money && { max_price: money, ...(!each ? { max_total: money } : whole && sums.length > 1 && { max_total: Math.max(...sums) }), ...(whole && { whole_order: true }) }),
    ...(minutes && { max_eta_minutes: minutes }),
  };
}

const NO_TIME_LIMIT = /\b(?:no (?:rush|hurry)|take your time|any ?time is|time (?:is not|isn't|doesn't|does not) matter|jaldi nahi)\b/;
const NO_PRICE_LIMIT = /\b(?:any price|no (?:price |budget )?limit|(?:price|money|budget) (?:is not|isn't|doesn't|does not|no) (?:matter|a problem|an issue|bar))\b/;

/** What the user takes back in plain words. */
export function readLifted(message: string): { price: boolean; eta: boolean } {
  const text = plain(message.replace(/\n/g, ' '));
  return { price: NO_PRICE_LIMIT.test(text), eta: NO_TIME_LIMIT.test(text) };
}
