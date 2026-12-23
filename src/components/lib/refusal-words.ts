import type { Refusal } from '@/contract';

/** Refusals are also read by a model, so some of them name a tool. A person gets these words instead. */
const OWN_WORDS: Partial<Record<Refusal['code'], string>> = {
  UNAUTHENTICATED: 'Your login has ended. Log in again, your rules and orders are still there.',
  PROFILE_MISSING: 'Choose your city and what you eat first, then I can check every dish.',
  CART_EMPTY: 'There is nothing in the cart yet. Pick a dish first.',
  OTHER_RESTAURANT_IN_CART: 'Your cart already holds dishes from another kitchen, and one order comes from one kitchen.',
  CONFIRMATION_EXPIRED: 'That bill was too old, so nothing was ordered.',
  CONFIRMATION_INVALID: 'That bill no longer counts, so nothing was ordered.',
  CONFIRMATION_USED: 'That bill was already used. Nothing was ordered a second time.',
  CART_CHANGED: 'The cart, a price or your rules changed after that bill, so nothing was ordered.',
};

export const refusalWords = ({ code, message }: Refusal) => OWN_WORDS[code] ?? message;
