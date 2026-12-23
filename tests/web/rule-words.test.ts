import { describe, expect, it } from 'vitest';
import type { Catalog, Profile } from '@/contract';
import { ruleWords, shortCheck } from '@/components/lib/rule-words';
import { itemsLine } from '@/components/lib/words';
import { buildReceipt } from '@/domain/receipt';
import { searchCatalog } from '@/domain/search';
import dishes from '../../data/twiggy_genie_v1/dishes.json';
import restaurants from '../../data/twiggy_genie_v1/restaurants.json';

// The page reads the sentences of the server. These tests run on the real sentences, so a new wording is noticed here.
const catalog = { restaurants, dishes } as unknown as Catalog;
const profile: Profile = { city: 'Bengaluru', diet: 'veg', allergens: ['peanut'], unlabelled_allergies: [], budget: 500, address: null };
const base = { veg_only: false, open_only: true, limit: 10 };
const labels = (who: Profile, input: object) => searchCatalog(catalog, who, { ...base, ...input }).counts.map((count) => ruleWords(count).label);

describe('words of the counter', () => {
  it('names each rule of the brief', () => {
    expect(labels(profile, { min_spice: 3, max_price: 300, max_eta_minutes: 30 }))
      .toEqual(['Bengaluru', 'Open now', 'Veg', 'No peanut', 'Spicy', 'Up to ₹300', 'In 30 min']);
  });
  it('names every rule there is, in another city', () => {
    const who: Profile = { ...profile, city: 'Pune', diet: 'nonveg', allergens: [] };
    expect(labels(who, { veg_only: true, query: 'paneer', cuisine: 'Chinese', max_spice: 1, max_price: 250.5, min_rating: 4.2, max_eta_minutes: 20 })).toEqual([
      'Pune', 'Open now', 'Any diet', 'No allergy named', 'Veg only', '“paneer”', 'Chinese', 'Mild', 'Up to ₹250.5', 'Rated 4.2+', 'In 20 min',
    ]);
    expect(labels({ ...profile, diet: 'jain', allergens: ['tree_nut', 'soy'] }, { min_spice: 1, max_spice: 3 }).slice(2))
      .toEqual(['Jain', 'No tree nut, soy', 'Spice 1 to 3']);
  });
});

describe('short words of the checks', () => {
  const dish = catalog.dishes.find(({ id }) => id === 'D0618')!;
  const place = catalog.restaurants.find(({ id }) => id === dish.restaurant_id)!;
  const bill = (who: Profile, limits: object, lines: Parameters<typeof buildReceipt>[0]['lines'] = [{ dish, quantity: 1 }]) => {
    const receipt = buildReceipt({
      profile: who, restaurant: { ...place, restaurant_id: place.id }, lines, kitchen: [dish],
      delivery: { eta_minutes: 19, prep_minutes: 12, travel_minutes: 7, distance_km: 2.1, measured_to: 'city_middle', address: null }, ...limits,
    });
    return receipt.checks.map((check) => shortCheck(check, receipt));
  };
  it('says the limits of the user', () => {
    expect(bill(profile, { max_total: 300, max_eta_minutes: 30 }))
      .toEqual(['veg', 'no peanut listed', 'open now', '₹272 of your ₹300', '19 of your 30 min']);
  });
  it('claims no limit that was not named', () => {
    expect(bill({ ...profile, diet: 'nonveg', allergens: [] }, {})).toEqual(['no limits', 'none named', 'open now', '₹272', 'about 19 min']);
  });
  it('keeps the full sentence of a check that failed', () => {
    expect(bill(profile, { max_total: 200 })[3]).toContain('above your limit of 200');
  });
});

it('adds up the same dish of host and friends, without the label of the server', () => {
  expect(itemsLine([{ name: 'A', quantity: 1 }, { name: 'A (Friend 1)', quantity: 2 }, { name: 'B (Large)', quantity: 1 }])).toBe('3 A, 1 B (Large)');
});
