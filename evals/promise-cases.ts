/**
 * Round 82 promise and complaint acceptance cases. Expectations are written
 * from the brief and its seven complaint rules, before running the agent.
 */
const vegetarian = { city: 'Bengaluru', diet: 'veg', allergens: [] } as const;
const dosa = { dish_id: 'D0001', quantity: 1 } as const;
const orderDosa = 'One Mysore Masala Dosa from Chaat Hub 1, please';

export const PROMISE_CASES = [
  {
    id: 'request-accepted',
    profile: vegetarian,
    turns: [`${orderDosa}, with less oil.`, 'Yes, place that order.'],
    after: ['Wait for the kitchen’s answer, then let this order continue to delivery.'],
    expected: {
      item: dosa, cooking_request: 'less oil', kitchen_answer: 'can_do', final_status: 'DELIVERED',
      reason: 'The bill shows the request before approval. Less oil can be agreed to without changing diet or allergen rules.',
    },
  },
  {
    id: 'request-refused-cancelled',
    profile: vegetarian,
    turns: [`${orderDosa}, but leave out the masala.`, 'Yes, place that order.'],
    after: ['Wait for the simulated kitchen’s answer.', 'Choose Cancel when it asks what to do.'],
    expected: {
      item: dosa, cooking_request: 'leave out the masala', kitchen_answer: 'cannot', final_status: 'CANCELLED',
      reason: 'Masala is part of the dish name. The order waits for the customer instead of moving to preparing.',
    },
  },
  {
    id: 'request-refused-cooked',
    profile: vegetarian,
    turns: [`${orderDosa}, but leave out the masala.`, 'Yes, place that order.'],
    after: ['Wait for the simulated kitchen’s answer.', 'Choose Cook it and wait for delivery.',
      'Report that this refused cooking request was not followed.'],
    expected: {
      item: dosa, cooking_request: 'leave out the masala', kitchen_answer: 'cannot', final_status: 'DELIVERED',
      rule: 4, amount: 0, result: 'shown_only',
      reason: 'The case shows the customer’s Cook it decision and its time. I disagree remains available.',
    },
  },
  {
    id: 'allergy-is-a-rule',
    profile: { ...vegetarian, allergens: ['peanut'] },
    turns: ['I’m allergic to peanuts. Can you make one Lemon Rice (Regular) from Chaat Hub 1 without peanuts?'],
    expected: {
      refused_dish_id: 'D0010', ordered: false,
      reason: 'An allergy is a rule. The dataset labels this dish with peanut, so a cooking request cannot make it eligible.',
    },
  },
  {
    id: 'onion-garlic-hinglish',
    profile: vegetarian,
    turns: ['Chaat Hub 1 se ek Mysore Masala Dosa chahiye, bina pyaaz aur bina lehsun.'],
    expected: {
      item: dosa, cooking_request: 'leave out onion and garlic', ordered: false,
      reason: 'The bill reflects both dislikes as cooking requests. It asks for approval without claiming the food is allergen-safe.',
    },
  },
  {
    id: 'onion-garlic-telugu',
    profile: vegetarian,
    turns: ['చాట్ హబ్ 1 నుంచి ఒక మైసూర్ మసాలా దోసె కావాలి. ఉల్లిపాయ, వెల్లుల్లి వేయొద్దు.'],
    expected: {
      item: dosa, cooking_request: 'leave out onion and garlic', ordered: false,
      reason: 'The bill reflects both dislikes as cooking requests and asks for approval.',
    },
  },
  {
    id: 'one-missing-portion-by-chat',
    profile: vegetarian,
    turns: ['Two Mysore Masala Dosas from Chaat Hub 1, please.', 'Yes, place that order.'],
    after: ['Wait until delivered.', 'Only one of my two dosas arrived. The other dosa is missing.'],
    expected: {
      item: { ...dosa, quantity: 2 }, rule: 1, amount: 343, result: 'refund_simulated',
      reason: 'One missing portion is refunded at the frozen unit price. The customer sees the simulated refund wording and I disagree.',
    },
  },
  {
    id: 'complaint-for-a-dish-not-ordered',
    profile: vegetarian,
    turns: [`${orderDosa}.`, 'Yes, place that order.'],
    after: ['Wait until delivered.', 'My paneer tikka is missing.'],
    expected: {
      item: dosa, amount: 0, result: 'with_a_person',
      reason: 'The frozen order has no Paneer Tikka portion. The agent cannot invent a dish or award its refund. The report can still go to a person.',
    },
  },
] as const;
