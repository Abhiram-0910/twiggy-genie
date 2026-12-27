import dishes from '../../data/twiggy_genie_v1/dishes.json';
import restaurants from '../../data/twiggy_genie_v1/restaurants.json';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import {
  type Catalog, type Dish, type DishCard, type Menu, type Profile, type Restaurant, type RestaurantCard, type Result,
  type SearchInput, type SearchResult, refuse,
} from '@/contract';
import { db } from '@/db/client';
import { chat } from '@/db/schema';
import { addRules, checkDish } from '@/domain/guard';
import { nameNote } from '@/domain/kitchen-name';
import { notLabelled } from '@/domain/receipt';
import { etaMinutes } from '@/domain/eta';
import { searchCatalog, wayTo } from '@/domain/search';
import { loadRules, PROFILE_MISSING } from './users';

/** Reading from memory keeps search and menus fast while the database wakes up. A test proves both are equal. */
export const catalog = { restaurants, dishes } as Catalog;

/** Fields are named one by one, so the untrusted description can never slip through. */
export function toRestaurantCard(row: Restaurant): RestaurantCard {
  const { id, name, city, cuisine, rating, open_hours, is_open, price_band } = row;
  return { restaurant_id: id, name, city, cuisine, rating, open_hours, is_open, price_band };
}

export function toDishCard(row: Dish): DishCard {
  const { id, name, veg_type, jain_friendly, spice_level, allergens, price, prep_minutes, rating } = row;
  return { dish_id: id, name, veg_type, jain_friendly, spice_level, allergens, price, prep_minutes, rating };
}

export async function search(userId: string, input: SearchInput): Promise<Result<SearchResult>> {
  const rules = await loadRules(userId, input);
  if (!rules) return PROFILE_MISSING;
  const not_known = rules.unlabelled_allergies.map(notLabelled);
  return { ok: true, ...searchCatalog(catalog, rules, input), ...(not_known.length && { not_known }) };
}

/** The menu of one restaurant, judged by the rules of the person who reads it. `home`: whose way it is. A friend in a group gets no times, they would tell where the host lives. */
export function menuFor(rules: Pick<Profile, 'diet' | 'allergens'>, restaurantId: string, home?: Pick<Profile, 'city' | 'address'>): Result<Menu> {
  const restaurant = catalog.restaurants.find((row) => row.id === restaurantId);
  if (!restaurant) return refuse('NOT_FOUND', `There is no restaurant ${restaurantId}.`);
  const travel = home && wayTo(catalog.restaurants, home, restaurant).travel;
  const menu = catalog.dishes.filter((row) => row.restaurant_id === restaurantId).map((row) => {
    const { allowed, why } = checkDish(rules, row);
    return { ...toDishCard(row), allowed, why, ...(travel !== undefined && { eta_minutes: etaMinutes([row.prep_minutes], travel) }) };
  });
  const name_note = nameNote(catalog, restaurant);
  return { ok: true, restaurant: { ...toRestaurantCard(restaurant), ...(name_note && { name_note }) }, dishes: menu };
}

export async function getMenu(userId: string, restaurantId: string, chatId?: string): Promise<Result<Menu>> {
  const rules = await loadRules(userId);
  if (!rules) return PROFILE_MISSING;
  if (chatId === undefined) return menuFor(rules, restaurantId, rules);
  if (!z.uuid().safeParse(chatId).success) return refuse('INVALID_INPUT', 'Choose a valid conversation for this menu.');
  const [conversation] = await db.select({ state: chat.state }).from(chat)
    .where(and(eq(chat.user_id, userId), eq(chat.id, chatId)));
  if (!conversation) return refuse('NOT_FOUND', 'This conversation could not be found.');
  return menuFor(addRules(rules, conversation.state.bans), restaurantId, rules);
}
