import { describe, expect, it } from 'vitest';
import type { Dish, Profile } from '@/contract';
import { buildReceipt, type ReceiptInput, refusalOf } from '@/domain/receipt';

const dish = (over: Partial<Dish> = {}): Dish => ({
  id: 'D0001', restaurant_id: 'R001', name: 'Dal', veg_type: 'veg', jain_friendly: true,
  spice_level: 1, allergens: [], price: 150, prep_minutes: 10, rating: 4, ...over,
});
const profile: Profile = { city: 'Pune', diet: 'veg', allergens: ['peanut'], unlabelled_allergies: [], budget: null, address: null };
const input = (over: Partial<ReceiptInput> = {}): ReceiptInput => ({
  profile,
  restaurant: { restaurant_id: 'R001', name: 'Test Kitchen', city: 'Pune', cuisine: 'Healthy', rating: 4, open_hours: '10:00-23:00', is_open: true, price_band: 2 },
  lines: [{ dish: dish(), quantity: 2 }],
  kitchen: [dish()],
  delivery: { eta_minutes: 25, prep_minutes: 10, travel_minutes: 15, distance_km: 4.8, measured_to: 'address', address: 'Home' },
  ...over,
});
const codeOf = (over: Partial<ReceiptInput>) => refusalOf(buildReceipt(input(over)), profile.city)?.refusal.code;

describe('receipt', () => {
  it('adds up the items only and says that fees are not in the data', () => {
    const receipt = buildReceipt(input({ lines: [{ dish: dish(), quantity: 2 }, { dish: dish({ id: 'D0002', price: 99 }), quantity: 1 }] }));
    expect(receipt.total).toBe(399);
    expect(receipt.not_known.join()).toContain('no delivery fee');
    expect(receipt.checks.every((check) => check.passed && check.based_on)).toBe(true);
    expect(refusalOf(receipt, profile.city)).toBeUndefined();
  });

  it.each([
    ['DIET_CONFLICT', { lines: [{ dish: dish({ veg_type: 'nonveg' }), quantity: 1 }] }],
    ['ALLERGEN_CONFLICT', { lines: [{ dish: dish({ allergens: ['peanut'] }), quantity: 1 }] }],
    ['RESTAURANT_CLOSED', { restaurant: { ...input().restaurant, is_open: false } }],
    ['OUT_OF_AREA', { restaurant: { ...input().restaurant, city: 'Delhi' as const } }],
    ['OVER_LIMIT', { max_total: 299 }],
    ['TOO_SLOW', { max_eta_minutes: 24 }],
  ] satisfies [string, Partial<ReceiptInput>][])('refuses with %s', (code, over) => {
    expect(codeOf(over)).toBe(code);
  });

  it('accepts a value exactly at the limit', () => {
    expect(codeOf({ max_total: 300, max_eta_minutes: 25 })).toBeUndefined();
  });

  it('puts the allergen before every other reason', () => {
    expect(codeOf({ lines: [{ dish: dish({ veg_type: 'nonveg', allergens: ['peanut'] }), quantity: 9 }], max_total: 1 })).toBe('ALLERGEN_CONFLICT');
  });

  it('says what the data cannot tell, and never calls an unlabelled allergy safe', () => {
    const receipt = buildReceipt(input({
      profile: { ...profile, unlabelled_allergies: ['fish'] },
      kitchen: [dish({ allergens: ['peanut'] })],
      delivery: { ...input().delivery, measured_to: 'city_middle', address: null },
    }));
    const text = receipt.not_known.join(' ');
    expect(receipt.not_known[0]).toMatch(/^Fish: not labelled\./);
    expect(text).toContain('Peanut: this kitchen also cooks with it. The data says nothing about traces.');
    expect(text).toContain('middle of the city');
  });

  it('says plainly when there is no allergen to check, also beside one without a label', () => {
    const says = (unlabelled_allergies: string[]) => buildReceipt(input({ profile: { ...profile, allergens: [], unlabelled_allergies } })).checks.find(({ rule }) => rule === 'allergens')!.says;
    expect(says([])).toBe('No allergen to check: you named none.');
    expect(says(['mustard'])).toBe('No allergen to check: you named none that the data labels.');
  });

  it('announces the second question', () => {
    expect(buildReceipt(input({ profile: { ...profile, budget: 200 } })).second_question.needed).toBe(true);
  });
});
