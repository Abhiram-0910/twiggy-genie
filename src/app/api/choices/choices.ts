import {
  ALLERGENS, type Allergen, allergenSchema, CITIES, type City, citySchema, CUISINES, DIETS, type Diet, dietSchema,
} from '@/contract';
import { checkDish } from '@/domain/guard';
import { catalog } from '@/server/catalog';
import { z } from 'zod';

export const choicesInputSchema = z.object({
  city: citySchema.optional(),
  diet: dietSchema.default('nonveg'),
  avoid: z.string().default('').transform((list) => list.split(',').filter(Boolean)).pipe(z.array(allergenSchema)),
});

/** What the data offers, for the lists and counts of a page. Facts of the catalogue only, nothing about a person. */
export type Choices = {
  cities: { name: City; kitchens: number; open: number }[];
  cuisines: { name: string; kitchens: number }[];
  /** How many dishes each diet allows. */
  diets: { name: Diet; dishes: number }[];
  /** How many dishes list this allergen. */
  allergens: { name: Allergen; dishes: number }[];
  dishes: number;
  /** How many of them the diet and the foods to avoid leave over. */
  fitting: number;
};

const some = <T extends object>(rows: T[], count: (row: T) => number) => rows.filter((row) => count(row) > 0);

export function readChoices({ city, diet, avoid }: z.output<typeof choicesInputSchema>): Choices {
  const kitchens = catalog.restaurants.filter((row) => !city || row.city === city);
  const here = new Set(kitchens.map(({ id }) => id));
  const dishes = catalog.dishes.filter((dish) => here.has(dish.restaurant_id));
  const allowed = (rules: { diet: Diet; allergens: Allergen[] }) => dishes.filter((dish) => checkDish(rules, dish).allowed).length;
  return {
    cities: some(CITIES.map((name) => {
      const rows = catalog.restaurants.filter((row) => row.city === name);
      return { name, kitchens: rows.length, open: rows.filter(({ is_open }) => is_open).length };
    }), (row) => row.kitchens),
    cuisines: some(CUISINES.map((name) => ({ name, kitchens: kitchens.filter(({ cuisine }) => cuisine === name).length })), (row) => row.kitchens),
    diets: DIETS.map((name) => ({ name, dishes: allowed({ diet: name, allergens: [] }) })),
    allergens: some(ALLERGENS.map((name) => ({ name, dishes: dishes.filter(({ allergens }) => allergens.includes(name)).length })), (row) => row.dishes),
    dishes: dishes.length,
    fitting: allowed({ diet, allergens: avoid }),
  };
}
