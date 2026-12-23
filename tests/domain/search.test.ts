import { describe, expect, it } from 'vitest';
import dishes from '../../data/twiggy_genie_v1/dishes.json';
import restaurants from '../../data/twiggy_genie_v1/restaurants.json';
import { type Catalog, type Profile, searchInputSchema } from '@/contract';
import { searchCatalog } from '@/domain/search';

const catalog = { dishes, restaurants } as Catalog;
const veg: Profile = {
  city: 'Bengaluru', diet: 'veg', allergens: ['peanut'], budget: null, address: null, unlabelled_allergies: [],
};

describe('searchCatalog', () => {
  it('reproduces the brief’s Bengaluru example from the actual catalog', () => {
    const input = searchInputSchema.parse({ min_spice: 3, max_price: 300, max_eta_minutes: 30 });
    const result = searchCatalog(catalog, veg, input);
    expect(result.counts.map(({ rule, dishes_left }) => [rule, dishes_left])).toEqual([
      ['city', 500], ['open', 450], ['diet', 358], ['allergens', 291],
      ['spice', 98], ['price', 60], ['eta', 5],
    ]);
    expect(result.fitting_dishes).toBe(5);
    expect(result.restaurants.flatMap(({ dishes }) => dishes.map(({ dish_id }) => dish_id))).toEqual([
      'D2114', 'D1815', 'D2421', 'D2707', 'D0618',
    ]);
    expect(result.nearest_miss).toBeNull();
    expect(result.removed_last_dishes).toBeNull();
    expect(result.ranking).toMatch(/rating.+ETA.+price.+ID/);
  });

  it('matches case and plurals across fields and applies cuisine, spice and restaurant rating', () => {
    const input = searchInputSchema.parse({
      veg_only: true, query: 'MYSORE dosas chaat', cuisine: 'South Indian',
      min_rating: 4.7, min_spice: 4, max_spice: 4, max_price: 343, max_eta_minutes: 38,
    });
    const result = searchCatalog(catalog, { ...veg, diet: 'nonveg' }, input);
    expect(result.counts.map(({ rule }) => rule)).toEqual([
      'city', 'open', 'diet', 'allergens', 'veg_only', 'query', 'cuisine', 'spice', 'price', 'rating', 'eta',
    ]);
    const row = result.restaurants.find(({ restaurant_id }) => restaurant_id === 'R001');
    expect(row?.rating).toBe(4.7);
    expect(row?.dishes).toContainEqual(expect.objectContaining({
      dish_id: 'D0001', rating: 4.1, price: 343, spice_level: 4, eta_minutes: 38,
    }));
    expect(result.restaurants.every(({ cuisine, rating }) => cuisine === 'South Indian' && rating >= 4.7)).toBe(true);
    expect(searchCatalog(catalog, veg, searchInputSchema.parse({ query: 'MYSORE dosas absentword' })).fitting_dishes).toBe(0);
  });

  it('limits restaurants and listed dishes without truncating the counts', () => {
    const result = searchCatalog(catalog, veg, searchInputSchema.parse({ limit: 1 }));
    expect(result.fitting_dishes).toBe(291);
    expect(result.restaurants).toHaveLength(1);
    const [first] = result.restaurants;
    expect(first?.dishes).toHaveLength(5);
    expect(first?.fitting_dishes).toBeGreaterThan(5);
    expect(first?.dishes[0]?.dish_id).toBe('D2106');
    expect(first?.dishes.map(({ rating }) => rating)).toEqual(
      first?.dishes.map(({ rating }) => rating).sort((a, b) => b - a),
    );
  });

  it('breaks equal ratings by ETA, then price, then dish ID', () => {
    const ids = new Set(['D0752', 'D0616', 'D2869', 'D1062']);
    const subset = { restaurants: catalog.restaurants, dishes: catalog.dishes.filter(({ id }) => ids.has(id)).reverse() };
    const result = searchCatalog(subset, { ...veg, diet: 'nonveg', allergens: [] }, searchInputSchema.parse({}));
    expect(result.restaurants.flatMap(({ dishes }) => dishes.map((dish) =>
      [dish.dish_id, dish.rating, dish.eta_minutes, dish.price],
    ))).toEqual([
      ['D0752', 4.0, 43, 156],
      ['D0616', 4.0, 43, 341],
      ['D2869', 4.0, 43, 341],
      ['D1062', 4.0, 50, 286],
    ]);
  });

  it('supports search in a city other than the profile city', () => {
    const input = searchInputSchema.parse({ city: 'Mumbai', open_only: false });
    const profile = { ...veg, address: { text: 'Bengaluru', lat: 12.97, lng: 77.59 } };
    const result = searchCatalog(catalog, profile, input);
    expect(result.counts[0]).toMatchObject({ rule: 'city', dishes_left: 500 });
    expect(result.counts.some(({ rule }) => rule === 'open')).toBe(false);
    expect(result.restaurants.every(({ city }) => city === 'Mumbai')).toBe(true);
    expect(result).toEqual(searchCatalog(catalog, { ...profile, address: null }, input));
  });

  it('finds the dish with the fewest broken preferences before considering its rank', () => {
    const result = searchCatalog(catalog, veg, searchInputSchema.parse({
      query: 'Mysore', max_price: 1, min_rating: 4.7, max_eta_minutes: 20,
    }));
    expect(result.fitting_dishes).toBe(0);
    expect(result.removed_last_dishes).toBe('price');
    expect(result.nearest_miss).toMatchObject({
      dish: { dish_id: 'D2114' },
      restaurant: { restaurant_id: 'R085' },
      breaks: [
        { rule: 'price', wanted: 'Up to ₹1 per dish', actual: '₹272 per dish' },
        { rule: 'rating', wanted: 'Restaurant rating of at least 4.7', actual: 'Restaurant rating of 4.6' },
      ],
    });
  });

  it('never relaxes city, open, diet, allergens or explicit veg_only', () => {
    const ids = new Set(['D0001', 'D0002', 'D0010', 'D0159', 'D0301', 'D0626']);
    const subset = { restaurants: catalog.restaurants, dishes: catalog.dishes.filter(({ id }) => ids.has(id)) };
    const input = searchInputSchema.parse({ open_only: false, veg_only: true, max_price: 1 });
    const profile = { ...veg, diet: 'eggetarian' } as const;
    expect(searchCatalog(subset, profile, input).nearest_miss?.dish.dish_id).toBe('D0001');
    const withoutSafeDish = { ...subset, dishes: subset.dishes.filter(({ id }) => id !== 'D0001') };
    expect(searchCatalog(withoutSafeDish, profile, input).nearest_miss).toBeNull();
    expect(searchCatalog(subset, { ...veg, diet: 'jain' }, input).nearest_miss).toBeNull();
  });

  it('reports no alternative when the requested cuisine is unavailable in the city', () => {
    const result = searchCatalog(catalog, { ...veg, city: 'Mumbai' }, searchInputSchema.parse({ cuisine: 'Desserts', max_price: 150 }));
    expect(result.fitting_dishes).toBe(0);
    expect(result.removed_last_dishes).toBe('cuisine');
    expect(result.nearest_miss).toBeNull();
  });

  it('keeps the requested cuisine in a near miss for price', () => {
    const result = searchCatalog(catalog, veg, searchInputSchema.parse({ cuisine: 'Desserts', max_price: 1 }));
    expect(result.nearest_miss).toMatchObject({ restaurant: { cuisine: 'Desserts' }, breaks: [{ rule: 'price' }] });
  });

  it('returns only public cards, including for a nearest miss', () => {
    const search = { query: 'Dosa Junction 7', limit: 20 };
    const fits = searchCatalog(catalog, veg, searchInputSchema.parse(search));
    expect(fits.restaurants).toContainEqual(expect.objectContaining({ restaurant_id: 'R007' }));
    const miss = searchCatalog(catalog, veg, searchInputSchema.parse({ ...search, max_price: 1 }));
    expect(miss.nearest_miss?.restaurant.restaurant_id).toBe('R007');
    for (const restaurant of [...fits.restaurants, miss.nearest_miss?.restaurant]) {
      expect(restaurant).not.toHaveProperty('description');
      expect(restaurant).not.toHaveProperty('lat');
      expect(restaurant).not.toHaveProperty('lng');
    }
  });

  it('attributes zero starting matches to the city in an empty catalog', () => {
    const result = searchCatalog({ restaurants: [], dishes: [] }, veg, searchInputSchema.parse({}));
    expect(result.removed_last_dishes).toBe('city');
    expect(result.nearest_miss).toBeNull();
    expect(result.counts.map(({ dishes_left }) => dishes_left)).toEqual([0, 0, 0, 0]);
  });
});
