import { expect, it } from 'vitest';
import { DEFAULT_CHAT_PROMPT, mergeRules, parseChatSearch } from '@/components/lib/parse-request';

it('reads every rule of the sentence in the brief', () => {
  expect(parseChatSearch(DEFAULT_CHAT_PROMPT).input).toEqual({
    open_only: true, max_price: 300, max_eta_minutes: 30, min_spice: 3, diet: 'veg', exclude_allergens: ['peanuts'],
  });
});

it.each([
  ['paneer, no peanuts or dairy', ['peanuts', 'dairy'], 'paneer'],
  ['no peanuts, paneer please', ['peanuts'], 'paneer'],
  ['no peanuts, egg or milk', ['peanuts', 'egg', 'milk'], undefined],
  ['no peanuts, milk, eggs under 300', ['peanuts', 'milk', 'eggs'], undefined],
  ['I have a peanut and milk allergy, dosa', ['peanut', 'milk'], 'dosa'],
  ['allergic to fish', ['fish'], undefined],
  ['gluten-free dosa without tree nuts', ['tree nuts', 'gluten'], 'dosa'],
  ['no spicy dosa', undefined, 'dosa'],
])('%s', (text, foods, query) => {
  const { input } = parseChatSearch(text);
  expect(input.exclude_allergens).toEqual(foods);
  expect(input.query).toBe(query);
});

it.each([['non-vegetarian biryani', undefined], ['jain food', 'jain'], ['I am vegetarian', 'veg'], ['non veg please', undefined]])('diet in "%s"', (text, diet) => {
  expect(parseChatSearch(text).input.diet).toBe(diet);
});

it('piles rules up and never loosens them', () => {
  expect(mergeRules({ diet: 'jain', exclude_allergens: ['milk'] }, { diet: 'veg', exclude_allergens: ['milk', 'fish'] }))
    .toEqual({ diet: 'jain', exclude_allergens: ['milk', 'fish'] });
});

it.each([
  ['burgers 2', undefined, undefined],
  ['pizza within 5 km', undefined, undefined],
  ['pizza within 10 km', undefined, undefined],
  ['at most 2 dishes under 300', 300, undefined],
  ['dosa under ₹300,30 minutes', 300, 30],
  ['biryani under 1,200', 1200, undefined],
  ['dosa less than rs. 250', 250, undefined],
])('limits in "%s"', (text, price, minutes) => {
  const { input } = parseChatSearch(text);
  expect([input.max_price, input.max_eta_minutes]).toEqual([price, minutes]);
});
