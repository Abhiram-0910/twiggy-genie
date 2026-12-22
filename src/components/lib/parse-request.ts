import { type AskInput, CITIES, CUISINES, type City, type SearchInput } from '@/contract';
import { parseAllergies, stricter } from '@/domain/guard';

export const DEFAULT_CHAT_PROMPT =
  "order something spicy under ₹300 that arrives in 30 minutes, no peanuts, I'm vegetarian";

const STOP_WORDS = new Set([
  'a', 'an', 'and', 'any', 'arrives', 'as', 'at', 'be', 'budget', 'by', 'can', 'could', 'delivery',
  'dish', 'dishes', 'eat', 'fast', 'food', 'for', 'from', 'get', 'give', 'have', 'hurry', 'i', 'im', 'in',
  'is', 'it', 'less', 'like', 'max', 'me', 'meal', 'min', 'mins', 'minute', 'minutes', 'more', 'my', 'need',
  'no', 'not', 'of', 'on', 'only', 'or', 'order', 'please', 'quick', 'rush', 'restaurant', 'restaurants',
  'show', 'something', 'spicy', 'mild', 'suggest', 'than', 'that', 'the', 'this', 'time', 'to',
  'under', 'veg', 'vegetarian', 'want', 'with', 'within', 'without', 'rupees', 'rs', 'inr',
  'peanut', 'peanuts', 'dairy', 'milk', 'gluten', 'soy', 'nut', 'nuts', 'egg', 'eggs', 'shellfish',
]);

const DIET_WORDS = new Set(['jain', 'eggetarian', 'eggitarian', 'allergic', 'allergy', 'allergies', 'avoid', 'free']);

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
  const lower = text.toLowerCase();
  const input: Partial<SearchInput> = { open_only: true };

  const priceMatch = lower.match(/(?:under|below|max|within|<=|up to)\s*(?:₹|rs\.?|inr)?\s*(\d{2,5})/i)
    ?? lower.match(/(?:₹|rs\.?)\s*(\d{2,5})/i);
  if (priceMatch?.[1]) input.max_price = Number(priceMatch[1]);

  const etaMatch = lower.match(/(\d{1,3})\s*(?:min|mins|minute|minutes)\b/i);
  if (etaMatch?.[1]) input.max_eta_minutes = Number(etaMatch[1]);

  if (/\b(?:very spicy|extra spicy|fiery)\b/i.test(lower)) input.min_spice = 4;
  else if (/\bspicy\b/i.test(lower)) input.min_spice = 3;
  else if (/\bmild\b/i.test(lower)) input.max_spice = 1;

  const diet = readDiet(lower);
  if (diet) input.diet = diet;
  const forbidden = readForbidden(lower);
  if (forbidden.length) input.exclude_allergens = forbidden;

  const city = CITIES.find((c: City) => lower.includes(c.toLowerCase()));
  if (city) input.city = city;

  const cuisine = CUISINES.find((c) => lower.includes(c.toLowerCase()));
  if (cuisine) input.cuisine = cuisine;

  const cleaned = lower
    .replace(/(?:under|below|max|within|<=|up to)\s*(?:₹|rs\.?|inr)?\s*\d+/gi, ' ')
    .replace(/(?:₹|rs\.?)\s*\d+/gi, ' ')
    .replace(/\d+\s*(?:min|mins|minute|minutes)\b/gi, ' ')
    .replace(/\bnon[\s-]?veg(?:etarian)?\b/g, ' ')
    .replace(/\b(?:no|without|avoid|allergic to|allergy to)\s+[a-z]+\b/gi, ' ')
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
