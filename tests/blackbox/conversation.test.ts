import { expect, it, onTestFinished } from 'vitest';
import { call, openClient, refused, success } from './client';

const CASES = [
  {
    name: 'peanut allergy',
    blocked: 'D0010',
    query: 'Lemon Rice Regular',
    requested: { exclude_allergens: ['peanut'] },
    rule: { diet: null, allergens: ['peanut'], unlabelled_allergies: [] },
    code: 'ALLERGEN_CONFLICT',
    end: 'remove',
  },
  {
    name: 'vegetarian diet',
    blocked: 'D0002',
    query: 'Chettinad Chicken',
    requested: { diet: 'veg' },
    rule: { diet: 'veg', allergens: [], unlabelled_allergies: [] },
    code: 'DIET_CONFLICT',
    end: 'order',
  },
] as const;

it.each(CASES)('filters $name in search and keeps it once applied to the cart', async (test) => {
  const { client } = await openClient({ diet: 'nonveg', allergens: [] });
  onTestFinished(() => client.close());
  const search = { query: test.query, limit: 20 };
  const baseline = await success(client, 'search_restaurants', search);
  expect(baseline.restaurants.flatMap(({ dishes }) => dishes.map(({ dish_id }) => dish_id))).toContain(test.blocked);

  const filtered = await success(client, 'search_restaurants', { ...search, ...test.requested });
  expect(filtered.restaurants.flatMap(({ dishes }) => dishes.map(({ dish_id }) => dish_id))).not.toContain(test.blocked);
  expect(filtered.nearest_miss?.dish.dish_id).not.toBe(test.blocked);
  expect(await success(client, 'search_restaurants', search)).toEqual(baseline);

  refused(await call(client, 'add_to_cart', { dish_id: test.blocked, ...test.requested }), test.code);
  expect(await success(client, 'view_cart')).toMatchObject({ restaurant: null, items: [] });
  expect(await success(client, 'view_cart')).not.toHaveProperty('asked_for');

  const guarded = await success(client, 'add_to_cart', { dish_id: 'D0001', ...test.requested });
  expect(guarded.asked_for).toEqual(test.rule);
  const looser = { diet: 'nonveg', exclude_allergens: [] };
  refused(await call(client, 'add_to_cart', { dish_id: test.blocked }), test.code);
  refused(await call(client, 'add_to_cart', { dish_id: test.blocked, ...looser }), test.code);
  expect(await success(client, 'view_cart')).toEqual(guarded);
  const later = await success(client, 'search_restaurants', { ...search, ...looser });
  expect(later.restaurants.flatMap(({ dishes }) => dishes.map(({ dish_id }) => dish_id))).not.toContain(test.blocked);

  if (test.end === 'remove') {
    await success(client, 'update_cart_item', { dish_id: 'D0001', quantity: 0 });
  } else {
    const preview = await success(client, 'preview_order', looser);
    expect(preview.receipt.asked_for).toEqual(test.rule);
    const order = await success(client, 'place_order', { confirmation_id: preview.confirmation_id });
    expect(order.items).toEqual([expect.objectContaining({ dish_id: 'D0001' })]);
  }
  const empty = await success(client, 'view_cart');
  expect(empty.items).toEqual([]);
  expect(empty).not.toHaveProperty('asked_for');
  expect((await success(client, 'add_to_cart', { dish_id: test.blocked })).items).toEqual([
    expect.objectContaining({ dish_id: test.blocked }),
  ]);
});
