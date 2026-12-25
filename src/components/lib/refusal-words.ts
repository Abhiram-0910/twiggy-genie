import type { Refusal } from '@/contract';
import { type Sentence, WORDS } from '@/components/words';

/** Refusals are also read by a model, so some of them name a tool. A person gets these words instead. */
const OWN_WORDS = {
  UNAUTHENTICATED: 'Your login has ended. Log in again, your rules and orders are still there.',
  PROFILE_MISSING: 'Choose your city and what you eat first, then I can check every dish.',
  CART_EMPTY: 'There is nothing in the cart yet. Pick a dish first.',
  CONFIRMATION_EXPIRED: 'That bill was too old, so nothing was ordered.',
  CONFIRMATION_INVALID: 'That bill no longer counts, so nothing was ordered.',
  CONFIRMATION_USED: 'That bill was already used. Nothing was ordered a second time.',
  CART_CHANGED: 'The cart, a price or your rules changed after that bill, so nothing was ordered.',
} satisfies Partial<Record<Refusal['code'], Sentence>>;
/** The server names dish and limit in English only, and has no field for them. So the other languages say what the code means. */
const BY_CODE: Record<Refusal['code'], Sentence> = {
  ...OWN_WORDS,
  DIET_CONFLICT: 'That does not fit the diet that holds for this order.',
  ALLERGEN_CONFLICT: 'That lists something you avoid.',
  RESTAURANT_CLOSED: 'That kitchen is closed right now.',
  OUT_OF_AREA: 'That kitchen is not in your city.',
  OTHER_RESTAURANT_IN_CART: 'Your cart holds dishes from another kitchen.',
  OVER_LIMIT: 'That is more than the limit you named.',
  TOO_SLOW: 'That would arrive later than you said.',
  NOT_FOUND: 'I could not find that.',
  INVALID_INPUT: 'That is not a value I can take.',
  RATE_LIMITED: 'That were many tries. Wait a minute, then try again.',
  CANNOT_CANCEL: 'The kitchen has started, so the order can no longer be cancelled.',
  SECOND_CONFIRMATION_NEEDED: 'Please say yes once more to this total.',
  TEMPORARY_ERROR: 'Something went wrong on our side. Please try again.',
};

export function refusalWords({ code, message }: Refusal, t = WORDS.en): string {
  if (code in OWN_WORDS) return t(BY_CODE[code]);
  // The page itself wrote some of them, and those say more than the code: "I cannot say if it went through".
  const known = t.any(message);
  return t.language === 'en' || known !== message ? known : t(BY_CODE[code]);
}
