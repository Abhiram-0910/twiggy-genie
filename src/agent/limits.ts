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
const BEFORE = "(?:under|below|less than|lower than|cheaper than|within|max(?:imum)?|up ?to|at most|no more than|not more than|not over|not above|budget|limit|<=?)(?: is| of|:| around| about)*";
const AFTER = '(?:se kam|se niche|ke andar|ke under|tak|se zyada nahi|se jyada nahi|max(?:imum)?|or less|or below|or under|budget|lopu|lopala|kante takkuva|से कम|के अंदर|तक|లోపు|లోపల|కంటే తక్కువ)';
/** Below this a bare number after "under" may just as well mean minutes or pieces. */
const CLEARLY_MONEY = 60;

function readMoney(text: string): number | undefined {
  const found: number[] = [];
  const keep = (value: string | undefined, sure: boolean) => { if (value && (sure || Number(value) >= CLEARLY_MONEY)) found.push(Number(value)); };
  const noTime = `(?!\\d|\\.\\d|${MINUTES}|(?:-| )?(?:hours?|hrs?|ghant))`;
  for (const [, mark, value, unit] of text.matchAll(new RegExp(`${BEFORE} ?(${RUPEES})? ?${NUMBER}${noTime} ?(${RUPEES})?`, 'gu'))) keep(value, Boolean(mark ?? unit));
  for (const [, mark, value, unit] of text.matchAll(new RegExp(`(${RUPEES})? ?${NUMBER}${noTime} ?(${RUPEES})? ?${AFTER}`, 'gu'))) keep(value, Boolean(mark ?? unit));
  return found.length ? Math.min(...found) : undefined;
}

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
  const text = message.normalize('NFC').toLowerCase().replace(/[०-९]/g, (digit) => String(digit.charCodeAt(0) - 0x0966))
    .replace(/[౦-౯]/g, (digit) => String(digit.charCodeAt(0) - 0x0c66))
    .replace(/(\d),(?=\d{2,3}(?!\d))/g, '$1').replace(/\s+/g, ' ');
  const money = readMoney(text);
  const minutes = readMinutes(text);
  const each = /\b(?:each|apiece|per (?:person|head|plate|dish|piece|portion))\b/.test(text);
  const whole = /\b(?:total|in all|altogether|overall|budget|sab mila(?:kar|ke)?)\b/.test(text);
  return {
    ...(money && { max_price: money, ...(!each && { max_total: money }), ...(whole && { whole_order: true }) }),
    ...(minutes && { max_eta_minutes: minutes }),
  };
}

const NO_TIME_LIMIT = /\b(?:no (?:rush|hurry)|take your time|any ?time is|time (?:is not|isn't|doesn't|does not) matter|jaldi nahi)\b/;
const NO_PRICE_LIMIT = /\b(?:any price|no (?:price |budget )?limit|(?:price|money|budget) (?:is not|isn't|doesn't|does not|no) (?:matter|a problem|an issue|bar))\b/;

/** What the user takes back in plain words. */
export function readLifted(message: string): { price: boolean; eta: boolean } {
  const text = message.toLowerCase().replace(/’/g, "'");
  return { price: NO_PRICE_LIMIT.test(text), eta: NO_TIME_LIMIT.test(text) };
}
