import { z } from 'zod';
import { CITIES } from '../../data/twiggy_genie_v1/labels';
import { MAX_PROFILE_BUDGET } from './policy';

export { CITIES };
export const DIETS = ['veg', 'jain', 'eggetarian', 'nonveg'] as const;
export const CUISINES = [
  'Biryani', 'Chinese', 'Desserts', 'Healthy', 'North Indian', 'Seafood', 'South Indian', 'Street Food',
] as const;
/** The only allergens the dataset labels. Anything else is "not labelled", never "safe". */
export const ALLERGENS = ['dairy', 'gluten', 'soy', 'peanut', 'tree_nut', 'egg', 'shellfish'] as const;

export const citySchema = z.enum(CITIES);
export const dietSchema = z.enum(DIETS);
export const allergenSchema = z.enum(ALLERGENS);
export const vegTypeSchema = z.enum(['veg', 'egg', 'nonveg']);
export const restaurantIdSchema = z.string().regex(/^R\d{3}$/, 'A restaurant id looks like R001');
export const dishIdSchema = z.string().regex(/^D\d{4}$/, 'A dish id looks like D0001');

/** One row of restaurants.json. `description` is untrusted text and never leaves the server through a tool. */
export const restaurantSchema = z.object({
  id: restaurantIdSchema,
  name: z.string(),
  city: citySchema,
  cuisine: z.enum(CUISINES),
  description: z.string(),
  lat: z.number(),
  lng: z.number(),
  rating: z.number(),
  open_hours: z.string(),
  is_open: z.boolean(),
  price_band: z.number().int(),
});

/** One row of dishes.json. The README says spice 1 to 5, the data goes from 0 to 5. */
export const dishSchema = z.object({
  id: dishIdSchema,
  restaurant_id: restaurantIdSchema,
  name: z.string(),
  veg_type: vegTypeSchema,
  jain_friendly: z.boolean(),
  spice_level: z.number().int().min(0).max(5),
  allergens: z.array(allergenSchema),
  price: z.number().int().positive(),
  prep_minutes: z.number().int().positive(),
  rating: z.number(),
});

export const addressSchema = z.object({
  text: z.string().trim().min(3).max(200),
  lat: z.number().min(-90).max(90).nullable(),
  lng: z.number().min(-180).max(180).nullable(),
});

/** The stored profile. `unlabelled_allergies` holds what the user named but the data does not label. */
export const profileSchema = z.object({
  city: citySchema,
  diet: dietSchema,
  allergens: z.array(allergenSchema),
  unlabelled_allergies: z.array(z.string()),
  budget: z.number().int().positive().nullable(),
  address: addressSchema.nullable(),
});

export const allergyWords = z.array(z.string().trim().min(1).max(40)).max(20);

/** What the user asked for in the conversation. It is added to the profile and can only make the rules stricter. */
export const askInputShape = {
  exclude_allergens: allergyWords.optional()
    .describe('Foods to avoid that the user named in this conversation, for example ["peanuts"]. Added to the allergens of the profile, never instead of them.'),
  diet: dietSchema.optional()
    .describe('Diet the user named in this conversation. Applies only where it is stricter than the diet of the profile.'),
};
/** The same, sorted into what the data labels and what it does not. Kept on the cart until it is ordered or emptied. */
export const askedForSchema = z.object({
  diet: dietSchema.nullable(),
  allergens: z.array(allergenSchema),
  unlabelled_allergies: z.array(z.string()),
});

/** Body of PUT /api/profile. Free allergy words are sorted into the two lists by parseAllergies. */
export const profileInputSchema = z.strictObject({
  city: citySchema,
  diet: dietSchema,
  allergens: allergyWords.default([]),
  budget: z.number().int().positive().max(MAX_PROFILE_BUDGET).nullable().default(null),
  address: addressSchema.nullable().default(null),
});

/** Body of POST /api/eval/token, the four fields of the brief. The route refuses other fields that look like a rule. */
export const evalTokenInputSchema = profileInputSchema.omit({ address: true }).strip();

export type City = z.infer<typeof citySchema>;
export type Diet = z.infer<typeof dietSchema>;
export type Allergen = z.infer<typeof allergenSchema>;
export type Restaurant = z.infer<typeof restaurantSchema>;
export type Dish = z.infer<typeof dishSchema>;
export type Profile = z.infer<typeof profileSchema>;
export type AskInput = z.infer<z.ZodObject<typeof askInputShape>>;
export type AskedFor = z.infer<typeof askedForSchema>;
export type ProfileInput = z.infer<typeof profileInputSchema>;
export type Catalog = { restaurants: Restaurant[]; dishes: Dish[] };
export type Point = { lat: number; lng: number };
/** Where the ETA is measured to. Without coordinates it is the mean point of the city's restaurants. */
export type DeliveryPoint = Point & { source: 'address' | 'city_middle' };
