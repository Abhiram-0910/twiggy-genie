import { and, asc, eq, sql } from 'drizzle-orm';
import {
  type AddInput, type Cart, type Dish, MAX_QUANTITY, type Restaurant, type Result, refuse, type UpdateInput,
} from '@/contract';
import { type Db, db } from '@/db/client';
import { cart, cartItem, dish, restaurant } from '@/db/schema';
import { checkDish } from '@/domain/guard';
import { toLine } from '@/domain/receipt';
import { toRestaurantCard } from './catalog';
import { loadProfile, PROFILE_MISSING } from './users';

export type CartContent = { version: number; restaurant: Restaurant | null; lines: { dish: Dish; quantity: number }[] };

/** Locks the cart of one user until the transaction ends, so cart changes and orders happen one after another. */
export async function lockCart(tx: Db, userId: string): Promise<void> {
  await tx.insert(cart).values({ user_id: userId }).onConflictDoNothing();
  await tx.select().from(cart).where(eq(cart.user_id, userId)).for('update');
}

export async function readCart(tx: Db, userId: string): Promise<CartContent> {
  const [row] = await tx.select().from(cart).where(eq(cart.user_id, userId));
  const rows = await tx.select({ dish, restaurant, quantity: cartItem.quantity }).from(cartItem)
    .innerJoin(dish, eq(dish.id, cartItem.dish_id))
    .innerJoin(restaurant, eq(restaurant.id, dish.restaurant_id))
    .where(eq(cartItem.user_id, userId))
    .orderBy(asc(dish.id));
  return { version: row?.version ?? 0, restaurant: rows[0]?.restaurant ?? null, lines: rows };
}

/** Every change raises the version, and with it every older confirmation id stops working. */
export async function raiseVersion(tx: Db, userId: string): Promise<void> {
  await tx.update(cart).set({ version: sql`${cart.version} + 1` }).where(eq(cart.user_id, userId));
}

function toCart(content: CartContent): { ok: true } & Cart {
  const items = content.lines.map((line) => toLine(line.dish, line.quantity));
  return {
    ok: true,
    restaurant: content.restaurant && toRestaurantCard(content.restaurant),
    items,
    item_count: items.reduce((sum, item) => sum + item.quantity, 0),
    total: items.reduce((sum, item) => sum + item.line_total, 0),
  };
}

export async function viewCart(userId: string): Promise<Result<Cart>> {
  return toCart(await readCart(db, userId));
}

export async function addToCart(userId: string, input: AddInput): Promise<Result<Cart>> {
  const profile = await loadProfile(userId);
  if (!profile) return PROFILE_MISSING;
  const [found] = await db.select({ dish, restaurant }).from(dish)
    .innerJoin(restaurant, eq(restaurant.id, dish.restaurant_id)).where(eq(dish.id, input.dish_id));
  if (!found) return refuse('NOT_FOUND', `There is no dish ${input.dish_id}.`);

  const verdict = checkDish(profile, found.dish);
  const about = { dish_ids: [found.dish.id] };
  if (verdict.allergens_hit.length) return refuse('ALLERGEN_CONFLICT', `${found.dish.name}: ${verdict.why}.`, about);
  if (!verdict.allowed) return refuse('DIET_CONFLICT', `${found.dish.name}: ${verdict.why}.`, about);
  if (found.restaurant.city !== profile.city) {
    return refuse('OUT_OF_AREA', `${found.restaurant.name} is in ${found.restaurant.city}, your profile says ${profile.city}.`, about);
  }
  if (!found.restaurant.is_open) return refuse('RESTAURANT_CLOSED', `${found.restaurant.name} is closed and takes no orders.`, about);

  return db.transaction(async (tx) => {
    await lockCart(tx, userId);
    const before = await readCart(tx, userId);
    const otherRestaurant = before.restaurant && before.restaurant.id !== found.restaurant.id;
    if (otherRestaurant && !input.replace_cart) {
      return refuse('OTHER_RESTAURANT_IN_CART',
        `Your cart holds dishes from ${before.restaurant?.name}. One order comes from one restaurant. Start over with replace_cart?`);
    }
    const already = before.lines.find((line) => line.dish.id === found.dish.id)?.quantity ?? 0;
    const quantity = already + input.quantity;
    if (quantity > MAX_QUANTITY) return refuse('INVALID_INPUT', `At most ${MAX_QUANTITY} of one dish; the cart has ${already}.`, about);
    if (otherRestaurant) await tx.delete(cartItem).where(eq(cartItem.user_id, userId));
    await tx.insert(cartItem).values({ user_id: userId, dish_id: found.dish.id, quantity })
      .onConflictDoUpdate({ target: [cartItem.user_id, cartItem.dish_id], set: { quantity } });
    await raiseVersion(tx, userId);
    return toCart(await readCart(tx, userId));
  });
}

export async function updateCartItem(userId: string, input: UpdateInput): Promise<Result<Cart>> {
  return db.transaction(async (tx) => {
    await lockCart(tx, userId);
    const line = and(eq(cartItem.user_id, userId), eq(cartItem.dish_id, input.dish_id));
    const changed = input.quantity === 0
      ? await tx.delete(cartItem).where(line).returning()
      : await tx.update(cartItem).set({ quantity: input.quantity }).where(line).returning();
    if (!changed.length) return refuse('NOT_FOUND', `Dish ${input.dish_id} is not in your cart.`);
    await raiseVersion(tx, userId);
    return toCart(await readCart(tx, userId));
  });
}
