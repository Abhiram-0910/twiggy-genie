import { randomUUID } from 'node:crypto';
import type { Dish, ProfileInput, Result } from '@/contract';
import { catalog } from '@/server/catalog';
import { createTestUser, findToken } from '@/server/tokens';

export const PROFILE: ProfileInput = { city: 'Bengaluru', diet: 'nonveg', allergens: [], budget: null, address: null };

export async function newUser(over: Partial<ProfileInput> = {}) {
  const made = await createTestUser({ ...PROFILE, ...over }, randomUUID());
  if (!made.ok) throw new Error(made.refusal.message);
  const found = await findToken(made.token);
  return { token: made.token, id: found!.userId };
}

/** The first dish of the dataset that fits, so no test depends on a made-up row. */
export function pick(test: (dish: Dish, open: boolean, city: string) => boolean): Dish {
  const found = catalog.dishes.find((dish) => {
    const { is_open, city } = catalog.restaurants.find((row) => row.id === dish.restaurant_id)!;
    return test(dish, is_open, city);
  });
  if (!found) throw new Error('No such dish in the dataset');
  return found;
}

export const code = (result: Result<object>) => (result.ok ? 'ok' : result.refusal.code);

export function must<T extends object>(result: Result<T>): T {
  if (!result.ok) throw new Error(`${result.refusal.code}: ${result.refusal.message}`);
  return result;
}
