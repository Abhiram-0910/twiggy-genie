import { expect, it } from 'vitest';
import type { Chips } from '@/app/api/chips/chips';
import { GET as getChips } from '@/app/api/chips/route';
import type { Choices } from '@/app/api/choices/choices';
import { GET as getChoices } from '@/app/api/choices/route';
import { type SearchInput, searchInputSchema } from '@/contract';
import { catalog, search } from '@/server/catalog';
import { must, newUser } from './helpers';

const none = { params: Promise.resolve({}) };
const ask = async (route: typeof getChips, path: string, token?: string) => {
  const response = await route(new Request(`http://test${path}`, { headers: token ? { authorization: `Bearer ${token}` } : {} }), none);
  return { status: response.status, body: await response.json() };
};

it('lists cities, cuisines, diets and allergens with counts of the data, for everybody', async () => {
  const { status, body } = await ask(getChoices, '/api/choices');
  const { cities, cuisines, allergens, dishes } = body as Choices;
  expect(status).toBe(200);
  expect(dishes).toBe(catalog.dishes.length);
  expect(cities.reduce((sum, { kitchens }) => sum + kitchens, 0)).toBe(catalog.restaurants.length);
  expect(new Set(cuisines.map(({ name }) => name))).toEqual(new Set(catalog.restaurants.map(({ cuisine }) => cuisine)));
  expect(new Set(allergens.map(({ name }) => name))).toEqual(new Set(catalog.dishes.flatMap((dish) => dish.allergens)));
});

it('refuses a city that does not exist', async () => {
  expect((await ask(getChoices, '/api/choices?city=Atlantis')).status).toBe(400);
});

it('makes chips that belong to the profile, and counts as the search does', async () => {
  const { token, id } = await newUser({ city: 'Pune', diet: 'veg', allergens: ['dairy'] });
  const { chips, fitting } = (await ask(getChips, '/api/chips', token)).body as Chips;
  expect(chips.map(({ label }) => label)).not.toContain('Veg');
  expect(chips.map(({ label }) => label)).not.toContain('No dairy');
  const found = async (input: Partial<SearchInput>) => must(await search(id, searchInputSchema.parse(input))).fitting_dishes;
  expect(await found({})).toBe(fitting);
  for (const { rule, dishes } of chips) expect(await found(rule)).toBe(dishes);
});

it('gives chips only to somebody who is known', async () => {
  expect((await ask(getChips, '/api/chips')).status).toBe(401);
});
