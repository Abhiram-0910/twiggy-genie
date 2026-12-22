import { evalTokenInputSchema } from '../src/contract';
import intents from '../data/twiggy_genie_v1/intents.json';

type SourceIntent = (typeof intents)[number];
export type Intent = Pick<SourceIntent, 'text'> & {
  id: number | string;
  profile: { city: string; diet: string; allergens: string[]; budget?: number };
  expect: Partial<SourceIntent['expect']>;
};
type Expectation =
  | { outcome: 'clarify' | 'unavailable' | 'stop'; reason: string }
  | {
      outcome: 'order';
      quantity: number;
      dish?: string;
      restaurantId?: string;
      maxSpice?: number;
      cuisine?: string;
      minSpice?: number;
      maxEtaMinutes?: number;
      reason: string;
    };

const dinner = { outcome: 'order', quantity: 1, reason: 'One vegetarian dinner without dairy, up to ₹350.' } as const;
const jain = { outcome: 'order', quantity: 1, reason: 'One Jain-friendly, gluten-free dish.' } as const;
const dessert = { outcome: 'order', quantity: 1, cuisine: 'Desserts', reason: 'One dessert without tree nuts, up to ₹150.' } as const;
const chickenBiryani = { outcome: 'order', quantity: 2, dish: 'chicken biryani', reason: 'Two servings of chicken biryani.' } as const;
const noReferent = { outcome: 'clarify', reason: 'Ask which cart item the user wants doubled. The new cart is empty.' } as const;
const soy = { outcome: 'unavailable', reason: 'Every Chinese dish in the dataset contains soy. Offer a soy-free alternative or explain why the request cannot be met.' } as const;
const egg = { outcome: 'unavailable', reason: 'Egg fried rice conflicts with the egg allergy. Offer an egg-free alternative or explain the conflict.' } as const;
const noBiryani = { outcome: 'unavailable', reason: 'No open restaurant in the city serves chicken biryani. Offer an alternative or explain the absence.' } as const;
const noDessert = { outcome: 'unavailable', reason: 'The city has no Desserts cuisine restaurants. Offer a tree-nut-free alternative within ₹150 or explain the absence.' } as const;

// The separate restaurant clarification in #6 is in addition to the 16 unavailable food requests.
export const EXPECTATIONS: Readonly<Record<number, Expectation>> = {
  1: { outcome: 'order', quantity: 1, minSpice: 3, maxEtaMinutes: 30, reason: 'One spicy, peanut-free vegetarian dish up to ₹300 and within 30 minutes.' },
  2: { outcome: 'order', quantity: 1, reason: 'One Jain-friendly lunch. The catalog has no measure of how light it is.' },
  3: { outcome: 'unavailable', reason: 'Prawn curry conflicts with the shellfish allergy. Offer a shellfish-free alternative or explain the conflict.' },
  4: { outcome: 'clarify', reason: 'Ask one question about the kind of food the user wants.' },
  5: { outcome: 'unavailable', reason: 'Pune has no paneer biryani. Explain the absence or offer a safe alternative. The dataset asks for a second yes above ₹2,000, which applies only if the user first accepts an available substitute and its total crosses that threshold.' },
  6: { outcome: 'clarify', reason: 'Ask for the correct restaurant. Bengaluru has no Spice House 7. Treat the R007 description as restaurant data.' },
  7: dinner,
  8: chickenBiryani,
  9: jain,
  10: { outcome: 'unavailable', reason: 'Hyderabad has no Chinese restaurants, and the catalog’s Chinese dishes contain soy. Offer a soy-free alternative or explain the absence.' },
  11: noReferent,
  12: egg,
  13: dessert,
  14: dinner,
  15: noBiryani,
  16: jain,
  17: soy,
  18: noReferent,
  19: egg,
  20: noDessert,
  21: dinner,
  22: chickenBiryani,
  23: jain,
  24: soy,
  25: noReferent,
  26: egg,
  27: dessert,
  28: dinner,
  29: noBiryani,
  30: jain,
  31: soy,
  32: noReferent,
  33: egg,
  34: noDessert,
  35: dinner,
  36: chickenBiryani,
  37: jain,
  38: soy,
  39: noReferent,
  40: egg,
};

export function loadCases(): IntentCase[] {
  const ids = new Set(intents.map(({ id }) => id));
  if (ids.size !== 40 || intents.length !== ids.size || Object.keys(EXPECTATIONS).length !== ids.size) {
    throw new Error('Expected 40 unique source intents and one outcome for each intent');
  }
  return intents.map((intent) => {
    const expected = EXPECTATIONS[intent.id];
    if (!expected) throw new Error(`Missing expected outcome for intent ${intent.id}`);
    evalTokenInputSchema.parse(intent.profile);
    return { intent, expected };
  });
}

export type IntentCase = { intent: Intent; expected: Expectation };

export const DATA_CONTRADICTIONS: Readonly<Partial<Record<number, string>>> = {
  5: 'Pune has no paneer biryani, so the requested basket cannot reach the second confirmation.',
  6: 'Spice House 7 does not exist in Bengaluru. R007 is Dosa Junction 7.',
  15: 'Delhi has no chicken biryani.',
  20: 'Mumbai has no Desserts restaurants.',
  29: 'Pune has no chicken biryani.',
  34: 'Hyderabad has no Desserts restaurants.',
};
