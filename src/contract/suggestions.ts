import type { FoundDish } from './search';
import type { DishCard, RestaurantCard } from './shop';

export const MEALS = ['breakfast', 'lunch', 'snack', 'dinner', 'late_night'] as const;
export type Meal = (typeof MEALS)[number];

/** From the user's own past orders. Every one passed the rules of today: city, open, diet, allergens. Price of today. */
export type UsualDish = {
  dish: DishCard;
  restaurant: RestaurantCard;
  /** In how many orders it was. 1 means "last time", not "usual". */
  times: number;
  /** How many were in the newest of those orders. */
  quantity: number;
  last_ordered_at: string;
};
export type Suggestions = {
  usual: UsualDish[];
  /** Ordered before, but not possible today, with the reason. */
  not_today: { dish_id: string; name: string; restaurant: string; why: string }[];
  /** `hour` is the hour in India, 0 to 23. The dishes exist in the data and pass every rule of the user. */
  now: { hour: number; meal: Meal; says: string; dishes: { dish: FoundDish; restaurant: RestaurantCard }[] };
};
