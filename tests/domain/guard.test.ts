import { describe, expect, it } from 'vitest';
import type { Diet, Dish } from '@/contract';
import { checkDish, parseAllergies } from '@/domain/guard';

const dish = (over: Partial<Dish>): Dish => ({
  id: 'D0001', restaurant_id: 'R001', name: 'Test', veg_type: 'veg', jain_friendly: false,
  spice_level: 1, allergens: [], price: 100, prep_minutes: 10, rating: 4, ...over,
});
const allowed = (diet: Diet, over: Partial<Dish>) => checkDish({ diet, allergens: [] }, dish(over)).allowed;

describe('diet', () => {
  it.each([
    // diet, veg, veg and jain-friendly, egg, nonveg
    ['veg', true, true, false, false],
    ['eggetarian', true, true, true, false],
    ['jain', false, true, false, false],
    ['nonveg', true, true, true, true],
  ] as const)('%s', (diet, veg, jain, egg, nonveg) => {
    expect(allowed(diet, { veg_type: 'veg' })).toBe(veg);
    expect(allowed(diet, { veg_type: 'veg', jain_friendly: true })).toBe(jain);
    expect(allowed(diet, { veg_type: 'egg' })).toBe(egg);
    expect(allowed(diet, { veg_type: 'nonveg' })).toBe(nonveg);
  });

  it('refuses a non-veg dish for a Jain user even if it is marked Jain-friendly', () => {
    expect(allowed('jain', { veg_type: 'nonveg', jain_friendly: true })).toBe(false);
  });
});

describe('allergens', () => {
  it('refuses on any overlap and names every reason', () => {
    const verdict = checkDish(
      { diet: 'veg', allergens: ['soy', 'peanut'] },
      dish({ veg_type: 'egg', allergens: ['egg', 'soy', 'peanut'] }),
    );
    expect(verdict).toMatchObject({ allowed: false, diet_ok: false, allergens_hit: ['soy', 'peanut'] });
    expect(verdict.why).toContain('soy, peanut');
    expect(verdict.why).toContain('egg');
  });

  it('sorts free words into labelled and not labelled', () => {
    expect(parseAllergies(['Peanuts', 'tree nut', 'TREE-NUTS', 'eggs', 'milk', 'Fish', 'sesame', ' '])).toEqual({
      allergens: ['peanut', 'tree_nut', 'egg', 'dairy'],
      unlabelled_allergies: ['fish', 'sesame'],
    });
  });

  it('finds the allergen inside a longer phrase', () => {
    expect(parseAllergies(['peanut butter', 'cow milk'])).toEqual({ allergens: ['peanut', 'dairy'], unlabelled_allergies: [] });
  });

  it('blocks both kinds of nut when the word is unclear', () => {
    expect(parseAllergies(['nuts']).allergens).toEqual(['peanut', 'tree_nut']);
  });
});
