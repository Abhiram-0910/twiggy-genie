import { CITIES, CUISINES, type City, type SearchInput } from '@/contract';

export const DEFAULT_CHAT_PROMPT =
  "order something spicy under ₹300 that arrives in 30 minutes, no peanuts, I'm vegetarian";

const STOP_WORDS = new Set([
  'a', 'an', 'and', 'any', 'arrives', 'as', 'at', 'be', 'budget', 'by', 'can', 'could', 'delivery',
  'dish', 'dishes', 'eat', 'fast', 'food', 'for', 'from', 'get', 'give', 'have', 'i', 'im', 'in',
  'is', 'it', 'less', 'like', 'max', 'me', 'meal', 'min', 'mins', 'minute', 'minutes', 'my', 'need',
  'no', 'not', 'of', 'on', 'only', 'or', 'order', 'please', 'quick', 'restaurant', 'restaurants',
  'show', 'something', 'spicy', 'mild', 'suggest', 'than', 'that', 'the', 'this', 'time', 'to',
  'under', 'veg', 'vegetarian', 'want', 'with', 'within', 'without', 'rupees', 'rs', 'inr',
  'peanut', 'peanuts', 'dairy', 'milk', 'gluten', 'soy', 'nut', 'nuts', 'egg', 'eggs', 'shellfish',
]);

export type ParsedChatSearch = {
  input: Partial<SearchInput>;
  namedAllergies: string[];
  summary: string;
};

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

  if (/\b(?:veg|vegetarian)\b/i.test(lower) && !/\bnon[\s-]?veg\b/i.test(lower)) {
    input.veg_only = true;
  }

  const city = CITIES.find((c: City) => lower.includes(c.toLowerCase()));
  if (city) input.city = city;

  const cuisine = CUISINES.find((c) => lower.includes(c.toLowerCase()));
  if (cuisine) input.cuisine = cuisine;

  const namedAllergies: string[] = [];
  const noMatches = lower.matchAll(/\b(?:no|without|allergic to)\s+([a-z]+)\b/g);
  for (const m of noMatches) {
    if (m[1]) namedAllergies.push(m[1]);
  }

  const cleaned = lower
    .replace(/(?:under|below|max|within|<=|up to)\s*(?:₹|rs\.?|inr)?\s*\d+/gi, ' ')
    .replace(/(?:₹|rs\.?)\s*\d+/gi, ' ')
    .replace(/\d+\s*(?:min|mins|minute|minutes)\b/gi, ' ')
    .replace(/\b(?:no|without|allergic to)\s+[a-z]+\b/gi, ' ')
    .replace(/[^a-z0-9\s]/g, ' ');

  const queryWords = cleaned
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length > 1 && !STOP_WORDS.has(w))
    .filter((w) => !city || w !== city.toLowerCase())
    .filter((w) => !cuisine || !cuisine.toLowerCase().split(/\s+/).includes(w));

  if (queryWords.length > 0) {
    input.query = queryWords.slice(0, 5).join(' ');
  }

  const parts: string[] = [];
  if (input.veg_only) parts.push('veg only');
  if (input.min_spice) parts.push(`spice ${input.min_spice}+`);
  if (input.max_spice !== undefined) parts.push(`spice <= ${input.max_spice}`);
  if (input.max_price) parts.push(`under ₹${input.max_price}`);
  if (input.max_eta_minutes) parts.push(`within ${input.max_eta_minutes} min`);
  if (input.cuisine) parts.push(input.cuisine);
  if (input.query) parts.push(`"${input.query}"`);

  return {
    input,
    namedAllergies,
    summary: parts.length ? parts.join(', ') : 'open restaurants in your city',
  };
}
