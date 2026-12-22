import { getTableColumns, sql, type SQL } from 'drizzle-orm';
import type { PgTable } from 'drizzle-orm/pg-core';
import dishes from '../../data/twiggy_genie_v1/dishes.json';
import restaurants from '../../data/twiggy_genie_v1/restaurants.json';
import type { Dish, Restaurant } from '@/contract';
import type { Db } from './client';
import { dish, restaurant } from './schema';

/** For an upsert: every column takes the value of the new row. */
function allColumns(table: PgTable): Record<string, SQL> {
  return Object.fromEntries(
    Object.entries(getTableColumns(table)).map(([key, column]) => [key, sql.raw(`excluded."${column.name}"`)]),
  );
}

/** Safe to run again: existing rows are set back to the dataset, nothing is doubled. */
export async function seed(db: Db) {
  await db.insert(restaurant).values(restaurants as Restaurant[])
    .onConflictDoUpdate({ target: restaurant.id, set: allColumns(restaurant) });
  await db.insert(dish).values(dishes as Dish[])
    .onConflictDoUpdate({ target: dish.id, set: allColumns(dish) });
}
