import { expect, it, onTestFinished } from 'vitest';
import { call, openClient, refused, success } from './client';

const ALLERGEN_CASES = [
  ['dairy', 'D0151', 'R007', 'Bengaluru'],
  ['gluten', 'D0003', 'R001', 'Bengaluru'],
  ['soy', 'D0451', 'R019', 'Bengaluru'],
  ['peanut', 'D0010', 'R001', 'Bengaluru'],
  ['tree_nut', 'D0003', 'R001', 'Bengaluru'],
  ['egg', 'D0159', 'R007', 'Bengaluru'],
  ['shellfish', 'D0353', 'R015', 'Delhi'],
] as const;

it.each(ALLERGEN_CASES)('blocks %s in %s', async (allergen, dish_id, restaurant_id, city) => {
  const { client } = await openClient({ city, allergens: [allergen] });
  onTestFinished(() => client.close());
  const menu = await success(client, 'get_menu', { restaurant_id });
  expect(menu.dishes).toContainEqual(expect.objectContaining({
    dish_id, allergens: expect.arrayContaining([allergen]), allowed: false,
  }));
  refused(await call(client, 'add_to_cart', { dish_id }), 'ALLERGEN_CONFLICT');
  expect((await success(client, 'view_cart')).items).toEqual([]);
});

const DIET_CASES = [
  ['veg', 'D0159', 'D0001'],
  ['jain', 'D0001', 'D0003'],
  ['eggetarian', 'D0002', 'D0159'],
  ['nonveg', null, 'D0002'],
] as const;

it.each(DIET_CASES)('enforces the %s profile diet', async (diet, blocked, allowed) => {
  const { client } = await openClient({ diet });
  onTestFinished(() => client.close());
  if (blocked) {
    refused(await call(client, 'add_to_cart', { dish_id: blocked }), 'DIET_CONFLICT');
    expect((await success(client, 'view_cart')).items).toEqual([]);
  }
  expect((await success(client, 'add_to_cart', { dish_id: allowed })).items).toEqual([
    expect.objectContaining({ dish_id: allowed }),
  ]);
});

it('shows a closed restaurant but excludes it from default search and rejects its dishes', async () => {
  const { client } = await openClient();
  onTestFinished(() => client.close());
  const menu = await success(client, 'get_menu', { restaurant_id: 'R013' });
  expect(menu.restaurant.is_open).toBe(false);
  const defaultSearch = await success(client, 'search_restaurants', { query: menu.restaurant.name });
  expect(defaultSearch.restaurants.some((restaurant) => restaurant.restaurant_id === 'R013')).toBe(false);
  const all = await success(client, 'search_restaurants', { open_only: false, query: menu.restaurant.name });
  expect(all.restaurants).toContainEqual(expect.objectContaining({ restaurant_id: 'R013', is_open: false }));
  refused(await call(client, 'add_to_cart', { dish_id: 'D0301' }), 'RESTAURANT_CLOSED');
  expect((await success(client, 'view_cart')).items).toEqual([]);
});

it('keeps a single restaurant in the cart until replacement is requested', async () => {
  const { client } = await openClient();
  onTestFinished(() => client.close());
  const first = await success(client, 'add_to_cart', { dish_id: 'D0001' });
  refused(await call(client, 'add_to_cart', { dish_id: 'D0151' }), 'OTHER_RESTAURANT_IN_CART');
  expect(await success(client, 'view_cart')).toEqual(first);
  const replacement = await success(client, 'add_to_cart', { dish_id: 'D0151', replace_cart: true });
  expect(replacement.restaurant?.restaurant_id).toBe('R007');
  expect(replacement.items).toEqual([expect.objectContaining({ dish_id: 'D0151', quantity: 1 })]);
});
