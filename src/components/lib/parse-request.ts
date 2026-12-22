import { type AskInput, CITIES, CUISINES, type City, type SearchInput } from '@/contract';
import { parseAllergies, stricter } from '@/domain/guard';

export const DEFAULT_CHAT_PROMPT =
  "order something spicy under ₹300 that arrives in 30 minutes, no peanuts, I'm vegetarian";

const STOP_WORDS = new Set([
  'a', 'about', 'above', 'affordable', 'again', 'all', 'also', 'am', 'an', 'and', 'any', 'anything',
  'approx', 'are', 'around', 'arrives', 'as', 'at', 'be', 'been', 'being', 'below', 'best', 'bit',
  'both', 'breakfast', 'bring', 'brunch', 'budget', 'but', 'by', 'can', 'capped', 'change', 'cheap',
  'cheapest', 'could', 'couple', 'craving', 'deliver', 'delivered', 'delivery', 'did', 'dinner', 'dish',
  'dishes', 'do', 'does', 'double', 'down', 'each', 'eat', 'eating', 'eight', 'every', 'extra', 'fast',
  'few', 'find', 'five', 'food', 'foods', 'for', 'four', 'free', 'fresh', 'from', 'get', 'give', 'good',
  'had', 'has', 'have', 'hello', 'hey', 'hi', 'hot', 'how', 'hungry', 'hurry', 'i', 'if', 'im', 'in',
  'inr', 'instead', 'is', 'it', 'item', 'items', 'just', 'least', 'less', 'like', 'little', 'looking',
  'lunch', 'make', 'max', 'me', 'meal', 'meals', 'min', 'mins', 'minute', 'minutes', 'more', 'most',
  'much', 'my', 'need', 'nice', 'nine', 'no', 'non', 'not', 'now', 'of', 'off', 'on', 'one', 'only',
  'option', 'options', 'or', 'order', 'our', 'out', 'over', 'per', 'piece', 'pieces', 'plate', 'plates',
  'please', 'quick', 'quickly', 'quite', 'really', 'replace', 'restaurant', 'restaurants', 'roughly',
  'rs', 'rupee', 'rupees', 'search', 'send', 'serving', 'servings', 'seven', 'should', 'show', 'six',
  'so', 'some', 'something', 'spicy', 'still', 'suggest', 'supper', 'swap', 'tasty', 'ten', 'than',
  'thank', 'thanks', 'that', 'the', 'then', 'these', 'this', 'those', 'three', 'time', 'to', 'today',
  'tonight', 'too', 'try', 'two', 'under', 'up', 'us', 'veg', 'vegetarian', 'very', 'want', 'was',
  'we', 'were', 'what', 'when', 'where', 'which', 'who', 'will', 'with', 'within', 'without', 'would',
  'you', 'your',
]);

const DIET_WORDS = new Set(['jain', 'eggetarian', 'eggitarian', 'allergic', 'allergy', 'allergies', 'avoid']);

export type ParsedChatSearch = {
  input: Partial<SearchInput>;
  summary: string;
};

const isLabelled = (word: string) => parseAllergies([word]).allergens.length > 0;

const FOOD = '(?:tree nuts?|[a-z]+)';
// After a comma, "paneer please" or "egg fried rice" is the dish wanted, not one more food to avoid.
const DISH = '\\s*(?:paneer|butter|cheese|tofu|ghee|egg|prawn|crab)\\s+(?!or\\b|and\\b)[a-z]';
const LIST = `${FOOD}(?:\\s*(?:,(?!${DISH})|&|\\bor\\b|\\band\\b)\\s*(?:no )?${FOOD})*`;
const BEFORE = new RegExp(`\\b(?:no|without|avoid|allergic to|allergy to)\\s+(${LIST})`, 'g');
const AFTER = new RegExp(`\\b(${LIST})[\\s-]+(?:allergy|allergies|free)\\b`, 'g');

const ETA_RE = /\b(?:(?:in|within|under|below|less\s+than|at\s+most|not\s+more\s+than|no\s+more\s+than|max(?:imum)?|up\s+to)\s+)?(\d{1,3})\s*(?:min|mins|minute|minutes)\b/i;
const PRICE_LEAD_RE = /\b(?:under|below|less\s+than|at\s+most|not\s+more\s+than|no\s+more\s+than|max(?:imum)?(?:\s+budget)?|budget(?:\s+of)?|within|up\s+to)\s*(?:₹|rs\.?|inr)?\s*(\d{2,6})(?!\d|\s*(?:min|mins|minute|minutes|km|dishes|items|people|plates|portions|servings)\b)/i;
const PRICE_SYM_RE = /(?:₹|\brs\.?|\binr)\s*(\d{1,6})(?!\d|\s*(?:min|mins|minute|minutes)\b)/i;
const PRICE_TRAIL_RE = /(\d{1,6})\s*(?:rupees|rs\.?|inr)\b/i;
const MILD_SPICE_RE = /\b(?:not|no|non|less|without|not\s+too)[\s-]+(?:very\s+)?spicy\b|\bmild\b/i;

/**
 * Foods the message forbids: "no peanuts or milk", "allergic to fish", "a dairy allergy", "gluten-free".
 * The word right after "no" always counts. Others in the list count only if the data labels them, because
 * they may start a new thought: "no peanuts, paneer please". The page shows what was read.
 */
function readForbidden(lower: string): string[] {
  const foods = (list: string) => list.split(/\s*(?:,|&|\bor\b|\band\b)\s*/).map((word) => word.replace(/^no /, ''));
  const found: string[] = [];
  for (const [, list] of lower.matchAll(BEFORE)) {
    found.push(...foods(list!).filter((word, index) => isLabelled(word) || (index === 0 && !STOP_WORDS.has(word))));
  }
  for (const [, list] of lower.matchAll(AFTER)) found.push(...foods(list!).filter(isLabelled));
  return [...new Set(found)];
}

function readDiet(lower: string): AskInput['diet'] {
  if (/\bjain\b/.test(lower)) return 'jain';
  if (/\begg?[ei]tarian\b/.test(lower)) return 'eggetarian';
  return /\b(?:veg|vegetarian)\b/.test(lower.replace(/\bnon[\s-]?veg(?:etarian)?\b/g, ' ')) ? 'veg' : undefined;
}

/** Rules pile up from message to message, as they do on the cart. */
export function mergeRules(a: AskInput, b: AskInput): AskInput {
  const words = [...new Set([...(a.exclude_allergens ?? []), ...(b.exclude_allergens ?? [])])];
  const diet = a.diet && b.diet ? stricter(a.diet, b.diet) : (a.diet ?? b.diet);
  return { ...(diet && { diet }), ...(words.length && { exclude_allergens: words }) };
}

/** Parses deterministic search filters from a plain food request for /api/restaurants. */
export function parseChatSearch(text: string): ParsedChatSearch {
  const lower = text.toLowerCase().replace(/(\d),(?=\d{3}(?!\d))/g, '$1');
  const input: Partial<SearchInput> = { open_only: true };

  const etaMatch = lower.match(ETA_RE);
  if (etaMatch?.[1]) input.max_eta_minutes = Number(etaMatch[1]);
  const withoutEta = lower.replace(new RegExp(ETA_RE.source, 'gi'), ' ');

  const priceMatch = withoutEta.match(PRICE_LEAD_RE)
    ?? withoutEta.match(PRICE_SYM_RE)
    ?? withoutEta.match(PRICE_TRAIL_RE);
  if (priceMatch?.[1] && Number(priceMatch[1]) > 0) input.max_price = Number(priceMatch[1]);

  if (MILD_SPICE_RE.test(withoutEta)) input.max_spice = 1;
  else if (/\b(?:very spicy|extra spicy|fiery)\b/i.test(withoutEta)) input.min_spice = 4;
  else if (/\bspicy\b/i.test(withoutEta)) input.min_spice = 3;

  const diet = readDiet(lower);
  if (diet) input.diet = diet;
  const forbidden = readForbidden(lower);
  if (forbidden.length) input.exclude_allergens = forbidden;

  const city = CITIES.find((c: City) => lower.includes(c.toLowerCase()));
  if (city) input.city = city;

  const cuisine = CUISINES.find((c) => lower.includes(c.toLowerCase()));
  if (cuisine) input.cuisine = cuisine;

  const cleaned = withoutEta
    .replace(new RegExp(PRICE_LEAD_RE.source, 'gi'), ' ')
    .replace(new RegExp(PRICE_SYM_RE.source, 'gi'), ' ')
    .replace(new RegExp(PRICE_TRAIL_RE.source, 'gi'), ' ')
    .replace(new RegExp(MILD_SPICE_RE.source, 'gi'), ' ')
    .replace(/\bnon[\s-]?veg(?:etarian)?\b/g, ' ')
    .replace(/\b(?:no|without|avoid|allergic to|allergy to)\s+[a-z]+\b/gi, ' ')
    .replace(/\b[a-z]+[\s-]+(?:allergy|allergies|free)\b/gi, ' ')
    .replace(/[^a-z0-9\s]/g, ' ');

  const queryWords = cleaned
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length > 1 && !STOP_WORDS.has(w) && !DIET_WORDS.has(w) && !forbidden.some((food) => food.split(' ').includes(w)))
    .filter((w) => !city || w !== city.toLowerCase())
    .filter((w) => !cuisine || !cuisine.toLowerCase().split(/\s+/).includes(w));

  if (queryWords.length > 0) {
    input.query = queryWords.slice(0, 5).join(' ');
  }

  const parts: string[] = [];
  if (input.diet) parts.push(`diet ${input.diet}`);
  if (input.exclude_allergens) parts.push(`no ${input.exclude_allergens.join(', ')}`);
  if (input.min_spice) parts.push(`spice ${input.min_spice}+`);
  if (input.max_spice !== undefined) parts.push(`spice <= ${input.max_spice}`);
  if (input.max_price) parts.push(`under ₹${input.max_price}`);
  if (input.max_eta_minutes) parts.push(`within ${input.max_eta_minutes} min`);
  if (input.cuisine) parts.push(input.cuisine);
  if (input.query) parts.push(`"${input.query}"`);

  return {
    input,
    summary: parts.length ? parts.join(', ') : 'open restaurants in your city',
  };
}
