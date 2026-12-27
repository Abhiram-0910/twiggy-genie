import { and, eq } from 'drizzle-orm';
import { type Order, type Preview, type PreviewInput, type Profile, type Receipt, refuse, type Result } from '@/contract';
import { type Db, db } from '@/db/client';
import { cartItem, confirmation, groupCart, order } from '@/db/schema';
import { billOf } from '@/domain/bill';
import { CONFIRMATION_MINUTES, decide, fingerprint } from '@/domain/confirm';
import { addRules, ANSWER_FIRST, capFor, joinRules, refuseAtLimit, refuseDear, refuseUnanswered, withOpen } from '@/domain/guard';
import { deliveryPoint, distanceKm, etaMinutes, travelMinutes } from '@/domain/eta';
import { buildReceipt, refusalOf } from '@/domain/receipt';
import { type CartContent, countDishes, lockCart, NAMED_IN_CHAT, raiseVersion, readCart, storeAsk } from './cart';
import { catalog, toRestaurantCard } from './catalog';
import { toOrder } from './orders';
import { withToolHint } from './refusals';
import { askKitchen, kitchenOf } from './requests';
import { hashSecret, newSecret } from './tokens';
import { loadProfile, PROFILE_MISSING } from './users';

const CART_EMPTY = refuse('CART_EMPTY', 'Your cart is empty. Add a dish first.');

/** `profile` already holds the rules of this order. */
function receiptFor(profile: Profile, content: CartContent, limits: Limits): Receipt | undefined {
  const { restaurant, lines } = content;
  if (!restaurant) return undefined;
  const point = deliveryPoint(catalog.restaurants, profile);
  const km = distanceKm(restaurant, point);
  const travel = travelMinutes(km);
  const prep = lines.map((line) => line.dish.prep_minutes);
  return buildReceipt({
    profile, lines, asked_for: content.asked,
    max_total: limits.max_total, max_eta_minutes: limits.max_eta_minutes,
    restaurant: toRestaurantCard(restaurant),
    kitchen: catalog.dishes.filter((dish) => dish.restaurant_id === restaurant.id),
    delivery: {
      eta_minutes: etaMinutes(prep, travel), prep_minutes: Math.max(...prep), travel_minutes: travel,
      distance_km: Math.round(km * 10) / 10, measured_to: point.source, address: profile.address?.text ?? null,
    },
  });
}

/** The price per dish is a wish of the host for the own dishes. Friends choose theirs, and the total still holds for all. */
const tooDear = ({ cap, lines }: CartContent) => refuseDear(cap?.max_price, lines.filter(({ friend }) => !friend).map(({ dish }) => dish), NAMED_IN_CHAT, cap?.below);

/** Checked again before every bill and every order: a rule may have come after the wish, and then it is no wish any more. */
function refuseWishes(rules: Profile, { lines, group }: CartContent) {
  for (const { dish, friend, requests } of lines) {
    const eater = friend ? group?.friends.find(({ number }) => number === friend.number) ?? rules : rules;
    const judged = askKitchen(requests?.map(({ text }) => text), eater, dish.id, requests);
    if (!judged.ok) return judged;
  }
  return undefined;
}

const printOf = (profile: Profile, content: CartContent) => fingerprint({
  profile, cartVersion: content.version,
  lines: content.lines.map(({ dish, quantity }) => ({ dish_id: dish.id, quantity, unit_price: dish.price })),
});

/** Limits the user named at the preview. Kept with the id, because they must still hold when the order is placed. */
type Limits = { max_total?: number | null; max_eta_minutes?: number | null };

/** The id goes to the caller once; the table keeps only its hash. */
async function newConfirmation(tx: Db, userId: string, print: string, limits: Limits, stage: 1 | 2) {
  const confirmation_id = newSecret('conf');
  const expires_at = new Date(Date.now() + CONFIRMATION_MINUTES * 60_000);
  await tx.insert(confirmation).values({
    id_hash: hashSecret(confirmation_id), user_id: userId, fingerprint: print, stage, expires_at,
    max_total: limits.max_total, max_eta_minutes: limits.max_eta_minutes,
  });
  return { confirmation_id, expires_at: expires_at.toISOString() };
}

export async function previewOrder(userId: string, input: PreviewInput): Promise<Result<Preview>> {
  return db.transaction(async (tx) => {
    await lockCart(tx, userId);
    const profile = await loadProfile(userId, tx);
    if (!profile) return PROFILE_MISSING;
    const before = await readCart(tx, userId);
    if (!before.lines.length) return CART_EMPTY;
    // Stored before the checks: a refused preview must not be passable by leaving the rule out.
    const content = await storeAsk(tx, userId, before, input);
    const rules = addRules(profile, withOpen(content.asked, content.open));
    const cap = capFor(content.cap, countDishes(content.lines));
    const fromChat = cap !== undefined && cap < (input.max_total ?? Infinity);
    const minutes = content.cap?.max_eta_minutes;
    const timeFromChat = minutes !== undefined && minutes < (input.max_eta_minutes ?? Infinity);
    const limits: Limits = { max_total: fromChat ? cap : input.max_total, max_eta_minutes: timeFromChat ? minutes : input.max_eta_minutes };
    const receipt = receiptFor(rules, content, limits);
    if (!receipt) return CART_EMPTY;
    const refused = refusalOf(receipt, profile.city) ?? refuseUnanswered(content.open) ?? refuseWishes(rules, content) ?? tooDear(content)
      ?? refuseAtLimit(receipt.total, cap, content.cap?.below, NAMED_IN_CHAT);
    if (refused) {
      // The newest look at this cart ended in a no, so a yes to an older bill of it no longer counts, in whichever tab that bill stands.
      await raiseVersion(tx, userId);
      if (fromChat && !content.open?.sums.length && refused.refusal.code === 'OVER_LIMIT' && !refused.refusal.message.endsWith(NAMED_IN_CHAT)) refused.refusal.message += NAMED_IN_CHAT;
      if (timeFromChat && refused.refusal.code === 'TOO_SLOW') refused.refusal.message += NAMED_IN_CHAT;
      if (refused.refusal.code === 'ALLERGEN_CONFLICT' && content.open?.allergens.length && !refused.refusal.message.endsWith(ANSWER_FIRST)) refused.refusal.message += ANSWER_FIRST;
      return refused;
    }
    const made = await newConfirmation(tx, userId, printOf(rules, content), limits, 1);
    return { ok: true as const, ...made, receipt };
  });
}

/** One transaction under the lock of the cart: a second call at the same moment waits and then finds the id used. */
export async function placeOrder(userId: string, confirmationId: string): Promise<Result<Order>> {
  return db.transaction(async (tx) => {
    await lockCart(tx, userId);
    const id_hash = hashSecret(confirmationId);
    const [stored] = await tx.select().from(confirmation)
      .where(and(eq(confirmation.id_hash, id_hash), eq(confirmation.user_id, userId)));
    const profile = await loadProfile(userId, tx);
    if (!profile) return PROFILE_MISSING;
    const content = await readCart(tx, userId);
    const rules = addRules(profile, withOpen(content.asked, content.open));
    const receipt = receiptFor(rules, content, stored ?? {});
    const print = printOf(rules, content);
    const now = new Date();
    const decision = decide(stored, { fingerprint: print, total: receipt?.total ?? 0, budget: profile.budget, now });
    if (!decision.ok) return decision;
    if (!receipt) return CART_EMPTY;
    // Checked again now: the restaurant may have closed or its kitchen may have become slower since the preview.
    const refused = refusalOf(receipt, profile.city) ?? refuseUnanswered(content.open) ?? refuseWishes(rules, content) ?? tooDear(content);
    if (refused) return refused;

    const markUsed = (order_id: string | null) => tx.update(confirmation)
      .set({ used_at: now, order_id }).where(eq(confirmation.id_hash, id_hash));
    if (decision.action === 'ask_again') {
      await markUsed(null);
      const second = await newConfirmation(tx, userId, print, stored ?? {}, 2);
      return withToolHint(
        refuse('SECOND_CONFIRMATION_NEEDED', `Please confirm the total of ₹${receipt.total} again before placing the order.`, second),
        'Ask for another yes and only then call place_order with the new confirmation_id.',
      );
    }

    // The place as it is at the yes: a later change of the profile does not move a running order.
    const { lat, lng } = deliveryPoint(catalog.restaurants, profile);
    const row = {
      id: newSecret('ord'), user_id: userId, restaurant_id: receipt.restaurant.restaurant_id,
      confirmation_hash: id_hash, receipt: { ...receipt, destination: { lat, lng } }, placed_at: now, cancelled_at: null,
      bill: content.group?.lines.length ? billOf(content.lines, content.group.friends).filter((person) => person.lines.length) : null,
      kitchen: kitchenOf(receipt.items),
    };
    await tx.insert(order).values(row);
    await markUsed(row.id);
    await tx.delete(cartItem).where(eq(cartItem.user_id, userId));
    // Ends the link and the friends' keys, and takes their dishes out of the cart.
    await tx.delete(groupCart).where(eq(groupCart.user_id, userId));
    await raiseVersion(tx, userId, joinRules(null, null, content.open)); // the question about a food is still unanswered
    return { ok: true as const, ...toOrder(row, now) };
  });
}
