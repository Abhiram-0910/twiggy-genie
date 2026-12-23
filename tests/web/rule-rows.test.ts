import { describe, expect, it } from 'vitest';
import { askOf, ruleRows, toggleWords } from '@/components/lib/rule-rows';
import { longCheck, needsSecondYes, shortCheck } from '@/components/lib/rule-words';
import { secondQuestion } from '@/domain/confirm';
import type { Profile, Receipt } from '@/contract';

const profile: Profile = { city: 'Pune', diet: 'veg', allergens: ['dairy'], unlabelled_allergies: [], budget: 500, address: null };
const base = { profile, asked: null, fromGenie: null, typed: '', askAgainAbove: 2000 };
const values = (facts: Partial<Parameters<typeof ruleRows>[0]>) => Object.fromEntries(ruleRows({ ...base, ...facts }).map(({ id, value }) => [id, value]));

describe('the rules on the sheet', () => {
  it('shows the profile, and the budget as the point where Genie asks again', () => {
    expect(values({})).toEqual({ city: 'Pune', diet: 'Veg', avoid: 'No dairy', price: 'Ask me again above ₹500', time: 'Any time' });
    expect(values({ profile: { ...profile, budget: 9000 } }).price).toBe('Ask me again above ₹2,000');
  });
  it('adds what is typed and never loosens the profile', () => {
    expect(values({ typed: 'no peanuts, under ₹300 in 30 minutes, I eat everything' })).toMatchObject({
      diet: 'Veg', avoid: 'No dairy, peanut', price: 'Up to ₹300', time: 'Within 30 minutes',
    });
  });
  it('says that no city is chosen for somebody new', () => {
    expect(values({ profile: null })).toMatchObject({ city: 'Not chosen yet', diet: 'Any diet' });
  });
});

it('reads the sentence with the two functions of the server', () => {
  expect(askOf('jain food, no soy, under ₹200')).toMatchObject({ diet: 'jain', exclude_allergens: ['soy'], max_price: 200 });
});

it('puts the words of a chip into the sentence and takes them out again', () => {
  expect(toggleWords('', 'no soy')).toBe('No soy');
  expect(toggleWords('Dosa', 'under ₹300')).toBe('Dosa, under ₹300');
  expect(toggleWords('Dosa, under ₹300, no soy', 'under ₹300')).toBe('Dosa, no soy');
});

it('says before the yes that a second question will come', () => {
  const receipt = (total: number, budget: number | null) => ({ total, delivery: { eta_minutes: 20 }, second_question: secondQuestion(total, budget) }) as Receipt;
  const check = { rule: 'total' as const, passed: true, says: '', based_on: '' };
  expect(longCheck(check, receipt(544, 500))).toBe('₹544 is over your ₹500 budget');
  expect(longCheck(check, receipt(2100, null))).toBe('₹2,100 is above ₹2,000, so I ask twice');
  expect(shortCheck(check, receipt(544, 500))).toBe('₹544, over');
  expect(needsSecondYes(receipt(400, 500))).toBeNull();
});
