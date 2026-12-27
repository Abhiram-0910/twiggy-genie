import { z } from 'zod';
import { SEARCH_QUERY_EXAMPLE } from '../../data/twiggy_genie_v1/labels';
import { askInputShape, citySchema, CUISINES } from './catalog';
import { DEFAULT_SEARCH_RESTAURANTS, DISHES_PER_RESTAURANT, MAX_SEARCH_RESTAURANTS, MILD_MAXIMUM, SPICY_MINIMUM } from './policy';
import { dishCardSchema, restaurantCardSchema } from './shop';

/** Strict on purpose: an unknown limit is reported to the caller, never dropped in silence. */
export const searchInputSchema = z.strictObject({
  city: citySchema.optional().describe('Default: the city of the profile'),
  query: z.string().trim().min(1).max(80)
    .refine((text) => /[\p{L}\p{N}]/u.test(text), 'Needs at least one letter or digit').optional()
    .describe(`Food or restaurant words, for example "${SEARCH_QUERY_EXAMPLE}". Not a whole sentence.`),
  cuisine: z.enum(CUISINES).optional(),
  veg_only: z.boolean().default(false).describe('Only veg dishes, stricter than the diet of the profile'),
  max_price: z.number().positive().max(Number.MAX_VALUE).optional().describe('Highest price of one dish in rupees'),
  min_rating: z.number().min(0).max(5).optional().describe('Lowest restaurant rating'),
  max_eta_minutes: z.number().positive().max(Number.MAX_VALUE).optional().describe('Preparation plus travel, in minutes'),
  min_spice: z.number().int().min(0).max(5).optional().describe(`0 to 5. "Spicy" means ${SPICY_MINIMUM} or more.`),
  max_spice: z.number().int().min(0).max(5).optional().describe(`0 to 5. "Mild" means ${MILD_MAXIMUM} or less.`),
  open_only: z.boolean().default(true).describe('Closed restaurants cannot take orders'),
  ...askInputShape,
  limit: z.number().int().min(1).max(MAX_SEARCH_RESTAURANTS).default(DEFAULT_SEARCH_RESTAURANTS).describe('How many restaurants to return'),
  sort: z.enum(['price', 'eta', 'rating']).optional()
    .describe('Rank all matching dishes by lowest price, shortest arrival time, or highest dish rating before limiting the restaurants.'),
});

/** The order of the rules is fixed: each count is what is left after this rule and all before it. */
export const SEARCH_RULES = [
  'city', 'open', 'diet', 'allergens', 'veg_only', 'query', 'cuisine', 'spice', 'price', 'rating', 'eta',
] as const;
/** Only these may be loosened to find the nearest miss. Diet, allergens, city and open never are. */
export const RELAXABLE_RULES = ['query', 'cuisine', 'spice', 'price', 'rating', 'eta'] as const;

export const foundDishSchema = dishCardSchema.extend({ eta_minutes: z.number().int() });

export const searchResultSchema = z.object({
  city: citySchema,
  restaurants: z.array(restaurantCardSchema.extend({
    distance_km: z.number(),
    name_note: z.string().optional().describe('The name promises a food that the menu does not have'),
    fitting_dishes: z.number().int().describe(`How many dishes fit; at most ${DISHES_PER_RESTAURANT} are listed`),
    why: z.string().optional().describe('Why its best dish stands at this place'),
    dishes: z.array(foundDishSchema),
  })),
  fitting_dishes: z.number().int().describe('Dishes that pass every rule, in all restaurants'),
  counts: z.array(z.object({
    rule: z.enum(SEARCH_RULES),
    says: z.string(),
    dishes_left: z.number().int(),
  })),
  nearest_miss: z.object({
    restaurant: restaurantCardSchema,
    dish: foundDishSchema,
    breaks: z.array(z.object({
      rule: z.enum(RELAXABLE_RULES),
      wanted: z.string(),
      actual: z.string(),
    })),
  }).nullable().describe('Only when nothing fits: the closest safe dish and the wishes it breaks'),
  removed_last_dishes: z.enum(SEARCH_RULES).nullable().describe('Only when nothing fits: the rule that left zero'),
  not_known: z.array(z.string()).optional().describe('What the data cannot tell about these dishes. Say this to the user.'),
  ranking: z.string().describe('How the results are sorted, in plain words'),
});

export type SearchInput = z.infer<typeof searchInputSchema>;
export type SearchRule = (typeof SEARCH_RULES)[number];
export type RelaxableRule = (typeof RELAXABLE_RULES)[number];
export type FoundDish = z.infer<typeof foundDishSchema>;
export type SearchResult = z.infer<typeof searchResultSchema>;
