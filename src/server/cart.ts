import { and, asc, eq, sql } from 'drizzle-orm';
import {
  type AddInput, type AskedFor, type AskInput, type Cart, type Dish, MAX_QUANTITY, type Profile, type Restaurant, type Result, refuse,
  type UpdateInput,
} from '@/contract';
import { type Db, db } from '@/db/client';
import { cart, cartItem, dish, restaurant } from '@/db/schema';
import type { CartLine } from '@/domain/bill';
import { addRules, checkDish, mergeAsked, readAsk } from '@/domain/guard';
import { toLine } from '@/domain/receipt';
import { toRestaurantCard } from './catalog';
import { type OpenGroup, readGroup } from './group-store';
import { withToolHint } from './refusals';
import { loadProfile, PROFILE_MISSING } from './users';

export type CartContent = {
  version: number;
  asked: AskedFor | null;
  restaurant: Restaurant | null;
  /** The dishes of the user first, then those of friends in a group order. */
  lines: CartLine[];
  group: OpenGroup | null;
};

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
  const group = await readGroup(tx, userId);
  const lines = [...rows.map(({ dish, quantity }) => ({ dish, quantity })), ...(group?.lines ?? [])];
  return { version: row?.version ?? 0, asked: row?.asked_for ?? null, restaurant: rows[0]?.restaurant ?? (lines.length ? group!.restaurant : null), lines, group };
}

export async function findDish(dishId: string) {
  const [found] = await db.select({ dish, restaurant }).from(dish)
    .innerJoin(restaurant, eq(restaurant.id, dish.restaurant_id)).where(eq(dish.id, dishId));
  return found;
}

/** Refuses a dish that breaks the rules of the person who wants to eat it. Used for the user and for friends. */
export function refuseDish(rules: Pick<Profile, 'diet' | 'allergens'>, wanted: Dish, source = '') {
  const verdict = checkDish(rules, wanted);
  if (verdict.allowed) return undefined;
  const code = verdict.allergens_hit.length ? 'ALLERGEN_CONFLICT' : 'DIET_CONFLICT';
  return refuse(code, `${wanted.name}: ${verdict.why}.${source}`, { dish_ids: [wanted.id] });
}

export const refuseClosed = ({ is_open, name }: Restaurant, dishId: string) => (
  is_open ? undefined : refuse('RESTAURANT_CLOSED', `${name} is closed and takes no orders.`, { dish_ids: [dishId] })
);

/** Every change raises the version, and with it every older confirmation id stops working. Without `asked_for` the rules stay. */
export async function raiseVersion(tx: Db, userId: string, asked_for?: AskedFor | null): Promise<void> {
  await tx.update(cart).set({ version: sql`${cart.version} + 1`, asked_for }).where(eq(cart.user_id, userId));
}

/** Adds the rules of this call to the cart and returns the cart as it is then. Without a new rule nothing changes. */
export async function storeAsk(tx: Db, userId: string, content: CartContent, input: AskInput): Promise<CartContent> {
  const ask = readAsk(input);
  if (!ask) return content;
  const asked = mergeAsked(content.asked, ask);
  // Merging the stored rules with themselves gives them the same field order, so the texts can be compared.
  if (JSON.stringify(asked) === JSON.stringify(mergeAsked(content.asked, content.asked))) return content;
  await raiseVersion(tx, userId, asked);
  return { ...content, asked, version: content.version + 1 };
}

function toCart(content: CartContent): { ok: true } & Cart {
  const items = content.lines.map((line) => toLine(line.dish, line.quantity, line.friend?.label));
  return {
    ok: true,
    restaurant: content.restaurant && toRestaurantCard(content.restaurant),
    items,
    item_count: items.reduce((sum, item) => sum + item.quantity, 0),
    total: items.reduce((sum, item) => sum + item.line_total, 0),
    ...(content.asked && { asked_for: content.asked }),
  };
}

export async function viewCart(userId: string): Promise<Result<Cart>> {
  return toCart(await readCart(db, userId));
}

/** Rules named in the chat count for the cart at once, and a bill from before them can no longer be ordered, wherever it was made. */
export async function hearRules(userId: string, asked: AskedFor | null): Promise<Result<Cart>> {
  return db.transaction(async (tx) => {
    await lockCart(tx, userId);
    const before = await readCart(tx, userId);
    if (!before.lines.length) return toCart(before);
    await raiseVersion(tx, userId, mergeAsked(before.asked, asked));
    return toCart(await readCart(tx, userId));
  });
}

export async function addToCart(userId: string, input: AddInput): Promise<Result<Cart>> {
  const found = await findDish(input.dish_id);
  return db.transaction(async (tx) => {
    await lockCart(tx, userId);
    const profile = await loadProfile(userId, tx);
    if (!profile) return PROFILE_MISSING;
    let before = await readCart(tx, userId);
    // A cart with dishes keeps a new rule even if this call is refused, so leaving it out next time does not help.
    if (before.lines.length) before = await storeAsk(tx, userId, before, input);
    if (!found) return refuse('NOT_FOUND', `There is no dish ${input.dish_id}.`);
    const about = { dish_ids: [found.dish.id] };
    const rules = addRules(profile, mergeAsked(before.asked, readAsk(input)));

    const source = checkDish(profile, found.dish).allowed ? ' This was asked for in this order.' : '';
    const forbidden = refuseDish(rules, found.dish, source);
    if (forbidden) return forbidden;
    if (found.restaurant.city !== profile.city) {
      return refuse('OUT_OF_AREA', `${found.restaurant.name} is in ${found.restaurant.city}, your profile says ${profile.city}.`, about);
    }
    const closed = refuseClosed(found.restaurant, found.dish.id);
    if (closed) return closed;
    if (before.group && before.group.restaurant.id !== found.restaurant.id) {
      return refuse('OTHER_RESTAURANT_IN_CART',
        `End your group order at ${before.group.restaurant.name} before choosing another restaurant.`);
    }

    const oldRestaurant = before.restaurant;
    const otherRestaurant = oldRestaurant !== null && oldRestaurant.id !== found.restaurant.id;
    if (otherRestaurant && !input.replace_cart) {
      return withToolHint(
        refuse('OTHER_RESTAURANT_IN_CART', `Your cart already holds dishes from ${oldRestaurant.name}.`),
        'Ask whether to replace the cart, then use replace_cart only if the user agrees.',
      );
    }
    const already = before.lines.find((line) => !line.friend && line.dish.id === found.dish.id)?.quantity ?? 0;
    const quantity = already + input.quantity;
    if (quantity > MAX_QUANTITY) return refuse('INVALID_INPUT', `At most ${MAX_QUANTITY} of one dish; the cart has ${already}.`, about);
    if (otherRestaurant) await tx.delete(cartItem).where(eq(cartItem.user_id, userId));
    await tx.insert(cartItem).values({ user_id: userId, dish_id: found.dish.id, quantity })
      .onConflictDoUpdate({ target: [cartItem.user_id, cartItem.dish_id], set: { quantity } });
    await storeAsk(tx, userId, before, input);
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
    if (!changed.length) return refuse('NOT_FOUND', `Dish ${input.dish_id} is not among your own dishes in the cart.`);
    const after = await readCart(tx, userId);
    const emptied = after.lines.length === 0;
    await raiseVersion(tx, userId, emptied ? null : undefined);
    return toCart({ ...after, asked: emptied ? null : after.asked });
  });
}
