import { asc } from 'drizzle-orm';
import { expect, it } from 'vitest';
import dishes from '../../data/twiggy_genie_v1/dishes.json';
import restaurants from '../../data/twiggy_genie_v1/restaurants.json';
import { db } from '@/db/client';
import { dish, restaurant } from '@/db/schema';
import { seed } from '@/db/seed';

it('gives tables that equal the JSON files, also after a second run', async () => {
  await seed(db); // the first run happened when the database was opened
  expect(await db.select().from(restaurant).orderBy(asc(restaurant.id))).toEqual(restaurants);
  expect(await db.select().from(dish).orderBy(asc(dish.id))).toEqual(dishes);
});
