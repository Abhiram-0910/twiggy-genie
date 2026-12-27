import { isDeepStrictEqual } from 'node:util';
import { and, asc, eq, sql } from 'drizzle-orm';
import {
  type AddInput, type AskedFor, type AskInput, type Cart, type Dish, MAX_QUANTITY, type Profile, type Restaurant, type Result, refuse,
  type UpdateInput,
} from '@/contract';
import { type Db, db } from '@/db/client';
import { cart, cartItem, dish, restaurant } from '@/db/schema';
import type { CartLine } from '@/domain/bill';
import {
  addRules, ANSWER_FIRST, type Cap, checkDish, joinRules, mergeAsked, type Open, readAsk, refuseDear, splitRules, type StoredRules, withEta, withOpen, type Freed, withoutFreed } from '@/domain/guard';
import { toLine } from '@/domain/receipt';
import { toRestaurantCard } from './catalog';
import { type OpenGroup, readGroup } from './group-store';
import { withToolHint } from './refusals';
import { askKitchen } from './requests';
import { loadProfile, PROFILE_MISSING } from './users';

export type CartContent = {
  version: number;
  asked: AskedFor | null;
  cap: Cap | null;
  open: Open | null;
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
  const rows = await tx.select({ dish, restaurant, quantity: cartItem.quantity, requests: cartItem.requests }).from(cartItem)
    .innerJoin(dish, eq(dish.id, cartItem.dish_id))
    .innerJoin(restaurant, eq(restaurant.id, dish.restaurant_id))
    .where(eq(cartItem.user_id, userId))
    .orderBy(asc(dish.id));
  const group = await readGroup(tx, userId);
  const lines = [...rows.map(({ dish, quantity, requests }) => ({ dish, quantity, requests })), ...(group?.lines ?? [])];
  return { version: row?.version ?? 0, ...splitRules(row?.asked_for ?? null), restaurant: rows[0]?.restaurant ?? (lines.length ? group!.restaurant : null), lines, group };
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
export async function raiseVersion(tx: Db, userId: string, asked_for?: StoredRules | null): Promise<void> {
  await tx.update(cart).set({ version: sql`${cart.version} + 1`, asked_for }).where(eq(cart.user_id, userId));
}

/** Adds the rules of this call to the cart and returns the cart as it is then. Without a new rule nothing changes. */
export async function storeAsk(tx: Db, userId: string, content: CartContent, input: AskInput): Promise<CartContent> {
  const ask = readAsk(input);
  if (!ask) return content;
  const asked = mergeAsked(content.asked, ask);
  // Merging the stored rules with themselves gives them the same field order, so the texts can be compared.
  if (JSON.stringify(asked) === JSON.stringify(mergeAsked(content.asked, content.asked))) return content;
  await raiseVersion(tx, userId, joinRules(asked, content.cap, content.open));
  return { ...content, asked, version: content.version + 1 };
}

function toCart(content: CartContent): { ok: true } & Cart {
  const items = content.lines.map((line) => toLine(line.dish, line.quantity, line.friend?.label, line.requests));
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

/** What stands on the cart besides its dishes: rules, price limit and a question about safety that is still open, whichever chat asked it. */
export async function rulesOnCart(userId: string) {
  const [row] = await db.select({ asked_for: cart.asked_for }).from(cart).where(eq(cart.user_id, userId));
  return splitRules(row?.asked_for ?? null);
}

/** What the user has taken out of his profile, after a question, leaves the rules of the order in the cart too. */
export async function dropRules(userId: string, freed: Freed): Promise<void> {
  await db.transaction(async (tx) => {
    await lockCart(tx, userId);
    const { asked, cap, open } = await readCart(tx, userId);
    if (asked) await raiseVersion(tx, userId, joinRules(withoutFreed(asked, freed), cap, open));
  });
}

/** A new chat over an empty cart starts without the rules of an older one. An open question stays. */
export async function forgetRules(userId: string): Promise<void> {
  await db.transaction(async (tx) => {
    await lockCart(tx, userId);
    const { lines, open } = await readCart(tx, userId);
    if (!lines.length) await raiseVersion(tx, userId, joinRules(null, null, open));
  });
}

/** The price limits of a chat: the whole order, the dishes it was said for, or each dish. */
export type ChatLimit = { max_total?: number; whole_order?: boolean; portions?: number; max_price?: number; below?: number[] };
export const NAMED_IN_CHAT = ' You named it in the chat with Genie. Name a higher one there, or empty the cart.';
export const countDishes = (lines: CartLine[]) => lines.reduce((sum, { quantity }) => sum + quantity, 0);
/** "Under 300" gives the same number for one dish and for the total, and then only the total is kept here: more dishes by hand are no fault. */
const toCap = ({ max_total, whole_order, portions, max_price, below }: ChatLimit, lines: CartLine[]): Cap | null => {
  const cap: Cap = {
    ...(max_total !== undefined && { max_total, ...(!whole_order && { portions: portions ?? countDishes(lines) }) }),
    ...(max_price !== undefined && max_price !== max_total && { max_price }),
  };
  return Object.keys(cap).length ? { ...cap, ...(below?.length && { below }) } : null;
};

/** Rules and price limit named in the chat count for the cart at once, and a bill from before them can no longer be ordered, wherever it was made. Without `limit` the one on the cart stays, and the same with `open`, which holds for an empty cart too. */
export async function hearRules(userId: string, asked: AskedFor | null, limit?: ChatLimit, open?: Open | null, eta?: number | null): Promise<Result<Cart>> {
  return db.transaction(async (tx) => {
    await lockCart(tx, userId);
    const before = await readCart(tx, userId);
    const still = open === undefined ? before.open : open;
    /** A new price leaves the limit on the time, and the other way round. */
    const capWith = (prices: Cap | null) => withEta(limit ? withEta(prices, before.cap?.max_eta_minutes) : before.cap, eta);
    if (!before.lines.length) {
      // The answer to an open question must hold here too, or a yes would let in what no answer keeps out.
      // A limit on the time or on the whole order does not depend on the dishes, so it waits here for the first one, whoever adds it.
      const lifted = limit && limit.max_total === undefined && limit.max_price === undefined;
      const cap = capWith(limit?.whole_order ? toCap(limit, []) : lifted ? null : before.cap);
      if (open !== undefined || !isDeepStrictEqual(cap, before.cap)) await raiseVersion(tx, userId, joinRules(mergeAsked(before.asked, asked), cap, still));
      return toCart(before);
    }
    await raiseVersion(tx, userId, joinRules(mergeAsked(before.asked, asked), capWith(limit ? toCap(limit, before.lines) : null), still));
    return toCart(await readCart(tx, userId));
  });
}

/** Puts the limits of the chat on a cart that the chat has just filled. Its bill was checked against the limit already, so it stays valid. */
export async function keepLimit(userId: string, { max_eta_minutes, ...limit }: ChatLimit & { max_eta_minutes?: number }): Promise<void> {
  await db.transaction(async (tx) => {
    await lockCart(tx, userId);
    const { lines, asked, cap, open } = await readCart(tx, userId);
    const prices = limit.max_price === undefined ? cap : withEta(toCap(limit, lines), cap?.max_eta_minutes);
    if (lines.length) await tx.update(cart).set({ asked_for: joinRules(asked, withEta(prices, max_eta_minutes), open) }).where(eq(cart.user_id, userId));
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
    const named = addRules(profile, mergeAsked(before.asked, readAsk(input)));
    const rules = addRules(named, withOpen(null, before.open));

    const source = checkDish(profile, found.dish).allowed ? (checkDish(named, found.dish).allowed ? ANSWER_FIRST : ' This was asked for in this order.') : '';
    const forbidden = refuseDish(rules, found.dish, source);
    if (forbidden) return forbidden;
    if (found.restaurant.city !== profile.city) {
      return refuse('OUT_OF_AREA', `${found.restaurant.name} is in ${found.restaurant.city}, your profile says ${profile.city}.`, about);
    }
    const closed = refuseClosed(found.restaurant, found.dish.id) ?? refuseDear(before.cap?.max_price, [found.dish], NAMED_IN_CHAT, before.cap?.below);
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
    const line = before.lines.find((one) => !one.friend && one.dish.id === found.dish.id);
    const already = line?.quantity ?? 0;
    const quantity = already + input.quantity;
    if (quantity > MAX_QUANTITY) return refuse('INVALID_INPUT', `At most ${MAX_QUANTITY} of one dish; the cart has ${already}.`, about);
    const wishes = askKitchen(input.kitchen_requests, rules, found.dish.id, line?.requests);
    if (!wishes.ok) return wishes;
    if (otherRestaurant) await tx.delete(cartItem).where(eq(cartItem.user_id, userId));
    await tx.insert(cartItem).values({ user_id: userId, dish_id: found.dish.id, quantity, requests: wishes.requests })
      .onConflictDoUpdate({ target: [cartItem.user_id, cartItem.dish_id], set: { quantity, requests: wishes.requests } });
    await storeAsk(tx, userId, before, input);
    await raiseVersion(tx, userId);
    return toCart(await readCart(tx, userId));
  });
}

export async function updateCartItem(userId: string, input: UpdateInput): Promise<Result<Cart>> {
  return db.transaction(async (tx) => {
    await lockCart(tx, userId);
    const line = and(eq(cartItem.user_id, userId), eq(cartItem.dish_id, input.dish_id));
    let requests;
    if (input.kitchen_requests && input.quantity > 0) {
      const [profile, before] = [await loadProfile(userId, tx), await readCart(tx, userId)];
      if (!profile) return PROFILE_MISSING;
      const wishes = askKitchen(input.kitchen_requests, addRules(profile, withOpen(before.asked, before.open)), input.dish_id, before.lines.find((one) => !one.friend && one.dish.id === input.dish_id)?.requests);
      if (!wishes.ok) return wishes;
      requests = wishes.requests;
    }
    const changed = input.quantity === 0
      ? await tx.delete(cartItem).where(line).returning()
      : await tx.update(cartItem).set({ quantity: input.quantity, requests }).where(line).returning();
    if (!changed.length) return refuse('NOT_FOUND', `Dish ${input.dish_id} is not among your own dishes in the cart.`);
    const after = await readCart(tx, userId);
    const emptied = after.lines.length === 0;
    await raiseVersion(tx, userId, emptied ? joinRules(null, null, after.open) : undefined); // an open question of Genie outlives the dishes
    return toCart({ ...after, asked: emptied ? null : after.asked });
  });
}
