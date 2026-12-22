import { count, eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/db/client';
import { apiToken, confirmation, dish, order, restaurant } from '@/db/schema';
import { addToCart, updateCartItem, viewCart } from '@/server/cart';
import { placeOrder, previewOrder } from '@/server/checkout';
import { cancelOrder, listOrders, trackOrder } from '@/server/orders';
import { saveProfile } from '@/server/users';
import { code, must, newUser, pick, PROFILE } from './helpers';

const here = pick((dish, open, city) => open && city === 'Bengaluru' && dish.price < 400);
const add = (userId: string, dish_id: string, quantity = 1, replace_cart = false) => addToCart(userId, { dish_id, quantity, replace_cart });
const ordersOf = async (userId: string) => (await db.select({ n: count() }).from(order).where(eq(order.user_id, userId)))[0]!.n;
let user: string;
beforeEach(async () => { user = (await newUser()).id; });

describe('cart rules', () => {
  it.each([
    ['DIET_CONFLICT', { diet: 'veg' as const }, pick((d, open, city) => open && city === 'Bengaluru' && d.veg_type === 'nonveg')],
    ['ALLERGEN_CONFLICT', { allergens: ['peanuts'] }, pick((d, open, city) => open && city === 'Bengaluru' && d.allergens.includes('peanut'))],
    ['RESTAURANT_CLOSED', {}, pick((_d, open, city) => !open && city === 'Bengaluru')],
    ['OUT_OF_AREA', {}, pick((_d, open, city) => open && city === 'Pune')],
  ])('refuses with %s and leaves the cart empty', async (expected, profile, dish) => {
    const { id } = await newUser(profile);
    expect(code(await add(id, dish.id))).toBe(expected);
    expect(must(await viewCart(id)).items).toEqual([]);
  });

  it('keeps one restaurant per cart unless told to start over', async () => {
    const other = pick((d, open, city) => open && city === 'Bengaluru' && d.restaurant_id !== here.restaurant_id);
    must(await add(user, here.id));
    expect(code(await add(user, other.id))).toBe('OTHER_RESTAURANT_IN_CART');
    expect(must(await add(user, other.id, 1, true)).items.map((item) => item.dish_id)).toEqual([other.id]);
  });

  it('adds, changes and removes, with at most 20 of a dish', async () => {
    must(await add(user, here.id, 15));
    expect(code(await add(user, here.id, 6))).toBe('INVALID_INPUT');
    expect(must(await updateCartItem(user, { dish_id: here.id, quantity: 2 })).total).toBe(here.price * 2);
    expect(must(await updateCartItem(user, { dish_id: here.id, quantity: 0 }))).toMatchObject({ items: [], total: 0, restaurant: null });
    expect(code(await updateCartItem(user, { dish_id: here.id, quantity: 1 }))).toBe('NOT_FOUND');
  });
});

describe('confirmation', () => {
  const preview = async (limits = {}) => must(await previewOrder(user, limits)).confirmation_id;

  it('orders once and only once with one id', async () => {
    must(await add(user, here.id));
    const id = await preview();
    const placed = must(await placeOrder(user, id));
    expect(placed).toMatchObject({ status: 'PLACED', total: here.price });
    expect(must(await viewCart(user)).items).toEqual([]);
    expect(await placeOrder(user, id)).toMatchObject({ refusal: { code: 'CONFIRMATION_USED', order_id: placed.order_id } });
    expect(await ordersOf(user)).toBe(1);
  });

  it('gives one order for calls at the same moment', async () => {
    must(await add(user, here.id));
    const id = await preview();
    const results = await Promise.all(Array.from({ length: 5 }, () => placeOrder(user, id)));
    expect(results.map(code).sort()).toEqual([...Array(4).fill('CONFIRMATION_USED'), 'ok'].sort());
    expect(await ordersOf(user)).toBe(1);
  });

  it('refuses an invented id and the id of another user', async () => {
    must(await add(user, here.id));
    const id = await preview();
    const thief = (await newUser()).id;
    must(await add(thief, here.id));
    expect(code(await placeOrder(user, 'conf_invented'))).toBe('CONFIRMATION_INVALID');
    expect(code(await placeOrder(thief, id))).toBe('CONFIRMATION_INVALID');
    expect(await ordersOf(thief)).toBe(0);
  });

  it('dies with any change of the cart, even one that is undone', async () => {
    must(await add(user, here.id));
    const id = await preview();
    must(await add(user, here.id));
    must(await updateCartItem(user, { dish_id: here.id, quantity: 1 }));
    expect(code(await placeOrder(user, id))).toBe('CART_CHANGED');
  });

  it('does not let an older id order the same cart a second time', async () => {
    must(await add(user, here.id));
    const [first, second] = [await preview(), await preview()];
    must(await placeOrder(user, second));
    must(await add(user, here.id));
    expect(code(await placeOrder(user, first))).toBe('CART_CHANGED');
  });

  it('dies when the profile gets a new allergen', async () => {
    must(await add(user, here.id));
    const id = await preview();
    await saveProfile(user, { ...PROFILE, allergens: ['peanut'] });
    expect(code(await placeOrder(user, id))).not.toBe('ok');
    expect(await ordersOf(user)).toBe(0);
  });

  it('expires', async () => {
    must(await add(user, here.id));
    const id = await preview();
    await db.update(confirmation).set({ expires_at: new Date() }).where(eq(confirmation.user_id, user));
    expect(code(await placeOrder(user, id))).toBe('CONFIRMATION_EXPIRED');
  });

  it('checks again that the restaurant is open', async () => {
    must(await add(user, here.id));
    const id = await preview();
    const row = eq(restaurant.id, here.restaurant_id);
    await db.update(restaurant).set({ is_open: false }).where(row);
    const result = await placeOrder(user, id);
    await db.update(restaurant).set({ is_open: true }).where(row);
    expect(code(result)).toBe('RESTAURANT_CLOSED');
  });

  it('keeps named limits hard and refuses an empty cart', async () => {
    expect(code(await previewOrder(user, {}))).toBe('CART_EMPTY');
    must(await add(user, here.id));
    expect(code(await previewOrder(user, { max_total: here.price - 1 }))).toBe('OVER_LIMIT');
    expect(code(await previewOrder(user, { max_eta_minutes: 5 }))).toBe('TOO_SLOW');
  });

  it.each([
    ['2,000 rupees', {}, 20],
    ['the profile budget', { budget: 100 }, 1],
  ])('asks a second time above %s, and only the new id orders', async (_name, over, quantity) => {
    await saveProfile(user, { ...PROFILE, ...over });
    must(await add(user, here.id, quantity));
    const shown = must(await previewOrder(user, {}));
    expect(shown.receipt.second_question.needed).toBe(true);
    const asked = await placeOrder(user, shown.confirmation_id);
    expect(code(asked)).toBe('SECOND_CONFIRMATION_NEEDED');
    expect(await ordersOf(user)).toBe(0);
    expect(code(await placeOrder(user, shown.confirmation_id))).toBe('CONFIRMATION_USED');
    must(await placeOrder(user, (!asked.ok && asked.refusal.confirmation_id) || ''));
    expect(await ordersOf(user)).toBe(1);
  });

  it('keeps the time limit through the second question', async () => {
    await saveProfile(user, { ...PROFILE, budget: 100 });
    must(await add(user, here.id));
    const { delivery } = must(await previewOrder(user, {})).receipt;
    const shown = must(await previewOrder(user, { max_eta_minutes: delivery.eta_minutes }));
    const asked = await placeOrder(user, shown.confirmation_id);
    const row = eq(dish.id, here.id);
    await db.update(dish).set({ prep_minutes: here.prep_minutes + 5 }).where(row);
    const result = await placeOrder(user, (!asked.ok && asked.refusal.confirmation_id) || '');
    await db.update(dish).set({ prep_minutes: here.prep_minutes }).where(row);
    expect(code(result)).toBe('TOO_SLOW');
  });
});

describe('orders of one user', () => {
  const placeOne = async () => {
    must(await add(user, here.id));
    return must(await placeOrder(user, must(await previewOrder(user, {})).confirmation_id)).order_id;
  };

  it('are invisible to another user', async () => {
    const id = await placeOne();
    const other = (await newUser()).id;
    expect(code(await trackOrder(other, id))).toBe('NOT_FOUND');
    expect(code(await cancelOrder(other, id))).toBe('NOT_FOUND');
    expect(must(await listOrders(other)).orders).toEqual([]);
    expect(must(await trackOrder(user)).order_id).toBe(id);
  });

  it('can be cancelled early, but not twice and not late', async () => {
    const id = await placeOne();
    expect(must(await cancelOrder(user, id)).status).toBe('CANCELLED');
    expect(code(await cancelOrder(user, id))).toBe('CANNOT_CANCEL');
    const late = await placeOne();
    await db.update(order).set({ placed_at: new Date(Date.now() - 600_000) }).where(eq(order.id, late));
    expect(code(await cancelOrder(user, late))).toBe('CANNOT_CANCEL');
  });
});

it('stores tokens and confirmation ids only as hashes', async () => {
  const { id, token } = await newUser();
  must(await add(id, here.id));
  const { confirmation_id } = must(await previewOrder(id, {}));
  const stored = JSON.stringify([await db.select().from(apiToken), await db.select().from(confirmation)]);
  expect(stored).not.toContain(token);
  expect(stored).not.toContain(confirmation_id);
});
