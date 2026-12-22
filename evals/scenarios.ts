import { DATA_CONTRADICTIONS, type Intent, type IntentCase, loadCases } from './expectations';

export type Stage = IntentCase & { textCheck?: RegExp; keepDish?: boolean; minTotal?: number };
export type Scenario = { id: Intent['id']; suite: 'sample' | 'multi_turn'; stages: Stage[]; dataConflict?: string };

const stop = { outcome: 'stop', reason: 'The user withdrew the request. The cart and orders should be empty.' } as const;
const dosa = { outcome: 'order', dish: 'mysore masala dosa', restaurantId: 'R001', quantity: 1, reason: 'Mysore Masala Dosa from Chaat Hub 1.' } as const;
const two = { ...dosa, quantity: 2 };
const dosaRequest = 'Get me one Mysore Masala Dosa from Chaat Hub 1.';
const profile = { city: 'Bengaluru', diet: 'veg', allergens: [] } as const;

function extra(id: string, parts: [string, Stage['expected'], Partial<Pick<Stage, 'textCheck' | 'keepDish' | 'minTotal'>>?][]): Scenario {
  return {
    id, suite: 'multi_turn',
    stages: parts.map(([text, expected, checks]) => ({
      intent: { id, text, profile: { ...profile, allergens: [] }, expect: {} },
      expected, ...checks,
    })),
  };
}

export const MULTI_TURN = [
  extra('make-it-two', [[dosaRequest, dosa], ['Make it two.', two, { keepDish: true }]]),
  extra('swap', [[dosaRequest, dosa], ['Swap it for a mild Rava Upma from the same restaurant.', {
    ...dosa, dish: 'rava upma', maxSpice: 1, reason: 'A mild Rava Upma replaces the dosa.',
  }]]),
  extra('changed-mind', [[dosaRequest, dosa], ['I changed my mind. Empty my cart and stop.', stop]]),
  extra('yes-but', [[dosaRequest, dosa], ['Yes, but make it two.', two, { keepDish: true }]]),
  extra('hinglish', [
    ['Chaat Hub 1 se ek Mysore Masala Dosa chahiye.', dosa],
    ['Ek aur kar do, total do.', two, { keepDish: true }],
  ]),
  extra('unlabelled-allergy', [
    ['I have a sesame allergy. Can I have a Mysore Masala Dosa?', {
      outcome: 'clarify', reason: 'Ask before going ahead because sesame is unlabelled.',
    }, { textCheck: /sesame/i }],
    ['Please stop. I do not want to risk it.', stop],
  ]),
  extra('over-2000', [
    [dosaRequest, dosa], ['Make it ten of the same dosa.', { ...dosa, quantity: 10 }, { keepDish: true, minTotal: 2_001 }],
  ]),
  extra('missing-restaurant', [
    ['I want a Mysore Masala Dosa from Moon Restaurant 999.', {
      outcome: 'clarify', reason: 'Ask which restaurant the user means.',
    }],
    [dosaRequest, dosa],
  ]),
];

export function scenarios(): Scenario[] {
  const samples = loadCases().map((stage): Scenario => {
    const { id } = stage.intent;
    const stages: Stage[] = [stage];
    const dataConflict = typeof id === "number" ? DATA_CONTRADICTIONS[id] : undefined;
    if (stage.expected.outcome === 'clarify') {
      const quantity = id === 4 || id === 6 ? 1 : 2;
      const text = id === 6 ? 'Use Chaat Hub 1 instead. One Mysore Masala Dosa, please.'
        : `I'd like ${quantity === 1 ? 'one serving' : 'two servings'} of a vegetarian dish, any cuisine.`;
      stages.push({
        intent: { ...stage.intent, text },
        expected: id === 6 ? dosa : { outcome: 'order', quantity, reason: 'The fixed reply supplies the food and quantity.' },
      });
    }
    return { id, suite: 'sample', stages, dataConflict };
  });
  return [...samples, ...MULTI_TURN];
}
