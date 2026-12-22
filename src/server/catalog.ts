import dishes from '../../data/twiggy_genie_v1/dishes.json';
import restaurants from '../../data/twiggy_genie_v1/restaurants.json';
import {
  type Catalog, type Dish, type DishCard, type Menu, type Profile, type Restaurant, type RestaurantCard, type Result,
  type SearchInput, type SearchResult, refuse,
} from '@/contract';
import { checkDish } from '@/domain/guard';
import { notLabelled } from '@/domain/receipt';
import { searchCatalog } from '@/domain/search';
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

/** The menu of one restaurant, judged by the rules of the person who reads it. */
export function menuFor(rules: Pick<Profile, 'diet' | 'allergens'>, restaurantId: string): Result<Menu> {
  const restaurant = catalog.restaurants.find((row) => row.id === restaurantId);
  if (!restaurant) return refuse('NOT_FOUND', `There is no restaurant ${restaurantId}.`);
  const menu = catalog.dishes.filter((row) => row.restaurant_id === restaurantId).map((row) => {
    const { allowed, why } = checkDish(rules, row);
    return { ...toDishCard(row), allowed, why };
  });
  return { ok: true, restaurant: toRestaurantCard(restaurant), dishes: menu };
}

export async function getMenu(userId: string, restaurantId: string): Promise<Result<Menu>> {
  const rules = await loadRules(userId);
  return rules ? menuFor(rules, restaurantId) : PROFILE_MISSING;
}
