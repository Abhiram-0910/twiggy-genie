import { expect, it, onTestFinished } from 'vitest';
import { call, openClient, refused, success } from './client';

const CASES = [
  ['Bengaluru', 'R001', 'BENGALURU', 'bAnGaLoRe'],
  ['Mumbai', 'R002', 'mUmBaI', 'BOMBAY'],
  ['Delhi', 'R003', 'dElHi', ' NeW DeLhI '],
  ['Hyderabad', 'R004', 'HYDERABAD', 'hYdErAbAd'],
  ['Pune', 'R005', 'PuNe', 'pOoNa'],
  ['Chennai', 'R006', 'CHENNAI', 'MaDrAs'],
] as const;

const TOKEN_CASES = CASES.flatMap(([city, , ...spellings]) => spellings.map((input) => ({ input, city })));

it.each(TOKEN_CASES)('normalizes "$input" to $city when creating an eval token', async ({ input, city }) => {
  const { client } = await openClient({ city: input });
  onTestFinished(() => client.close());
  expect((await success(client, 'search_restaurants', { limit: 1 })).city).toBe(city);
});

it('reads menus across all six cities with one token and refuses an out-of-area dish', async () => {
  const { client } = await openClient();
  onTestFinished(() => client.close());
  for (const [city, restaurant_id] of CASES) {
    const menu = await success(client, 'get_menu', { restaurant_id });
    expect(menu.restaurant).toMatchObject({ restaurant_id, city });
    expect(menu.dishes, city).toHaveLength(25);
  }
  refused(await call(client, 'add_to_cart', { dish_id: 'D0026' }), 'OUT_OF_AREA');
  expect((await success(client, 'view_cart')).items).toEqual([]);
});
