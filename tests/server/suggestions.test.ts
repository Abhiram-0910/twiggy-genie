import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { GET } from '@/app/api/suggestions/route';
import { CITIES, MEALS, type ProfileInput } from '@/contract';
import { db } from '@/db/client';
import { order } from '@/db/schema';
import { hourInIndia, MEAL_DISHES, mealAt } from '@/domain/meal';
import { addToCart } from '@/server/cart';
import { catalog } from '@/server/catalog';
import { placeOrder, previewOrder } from '@/server/checkout';
import { joinGroup, openGroup, setFriendItem } from '@/server/group';
import { cancelOrder } from '@/server/orders';
import { suggest } from '@/server/suggestions';
import { saveProfile } from '@/server/users';
import { must, newUser, pick, PROFILE } from './helpers';

const here = (test: (d: { veg_type: string; allergens: string[] }) => boolean) => pick((d, open, city) => open && city === 'Bengaluru' && test(d));
const veg = here((d) => d.veg_type === 'veg' && d.allergens.includes('peanut'));
const meat = here((d) => d.veg_type === 'nonveg');
const inIndia = (hour: number) => new Date(`2026-12-24T${String(hour).padStart(2, '0')}:30:00+05:30`);

async function orderOf(userId: string, dish_id: string, quantity = 1) {
  must(await addToCart(userId, { dish_id, quantity, replace_cart: true }));
  return must(await placeOrder(userId, must(await previewOrder(userId, {})).confirmation_id));
}

describe('your usual', () => {
  it('is empty without past orders', async () => {
    expect(must(await suggest((await newUser()).id))).toMatchObject({ usual: [], not_today: [] });
  });

  it('counts orders, takes the newest quantity, and leaves cancelled orders out', async () => {
    const { id } = await newUser();
    await orderOf(id, veg.id);
    await orderOf(id, veg.id, 2);
    await orderOf(id, meat.id);
    must(await cancelOrder(id, (await orderOf(id, meat.id)).order_id));
    expect(must(await suggest(id)).usual.map(({ dish, times, quantity }) => [dish.dish_id, times, quantity])).toEqual([[veg.id, 2, 2], [meat.id, 1, 1]]);
  });

  it('obeys the rules of today and says what is not possible and why', async () => {
    const { id } = await newUser();
    await orderOf(id, veg.id);
    await orderOf(id, meat.id);
    await saveProfile(id, { ...PROFILE, diet: 'veg' });
    expect(must(await suggest(id))).toMatchObject({ usual: [{ dish: { dish_id: veg.id } }], not_today: [{ dish_id: meat.id, why: expect.stringContaining('nonveg') }] });
    const chat = { diet: null, allergens: ['peanut' as const], unlabelled_allergies: [] };
    expect(must(await suggest(id, chat)).usual).toEqual([]);
    await saveProfile(id, { ...PROFILE, city: 'Pune' });
    expect(must(await suggest(id))).toMatchObject({ usual: [], not_today: [{ why: expect.stringContaining('Pune') }, {}] });
  });

  it('shows orders of this user only, and in a group order only the own dishes', async () => {
    const { id } = await newUser();
    must(await addToCart(id, { dish_id: veg.id, quantity: 1, replace_cart: false }));
    const { friend_key } = must(await joinGroup(must(await openGroup(id)).link_token, { name: 'Ravi', diet: 'nonveg', allergens: [] }));
    const other = catalog.dishes.find((d) => d.restaurant_id === veg.restaurant_id && d.id !== veg.id)!;
    must(await setFriendItem(friend_key, { dish_id: other.id, quantity: 1 }));
    must(await placeOrder(id, must(await previewOrder(id, {})).confirmation_id));
    expect((await db.select().from(order).where(eq(order.user_id, id)))[0]!.receipt.items).toHaveLength(2);
    expect(must(await suggest(id)).usual.map(({ dish }) => dish.dish_id)).toEqual([veg.id]);
    expect(must(await suggest((await newUser()).id)).usual).toEqual([]);
  });
});

describe('time of day', () => {
  it.each([[4, 'late_night'], [5, 'breakfast'], [10, 'breakfast'], [11, 'lunch'], [16, 'snack'], [19, 'dinner'], [22, 'dinner'], [23, 'late_night'], [0, 'late_night']])('%i h is %s', (hour, meal) => {
    expect(hourInIndia(inIndia(hour))).toBe(hour);
    expect(mealAt(hour)).toBe(meal);
  });

  it('uses only words that stand in the data', () => {
    for (const word of MEALS.flatMap((meal) => MEAL_DISHES[meal].dishes)) expect(catalog.dishes.some(({ name }) => name.toLowerCase().includes(word)), word).toBe(true);
  });

  it('has an idea for every city and meal, and every dish obeys the rules', async () => {
    const strict: Partial<ProfileInput> = { diet: 'veg', allergens: ['peanut'] };
    for (const city of CITIES) {
      const [free, bound] = [await newUser({ city }), await newUser({ city, ...strict })];
      for (const hour of [8, 13, 17, 20, 1]) {
        const idea = must(await suggest(free.id, null, inIndia(hour))).now;
        expect(idea.dishes.length, `${city} ${hour}`).toBeGreaterThan(0);
        for (const { dish, restaurant } of [...idea.dishes, ...must(await suggest(bound.id, null, inIndia(hour))).now.dishes]) {
          expect(restaurant).toMatchObject({ city, is_open: true });
          expect(restaurant).not.toHaveProperty('description');
          expect(MEAL_DISHES[idea.meal].dishes.some((part) => dish.name.toLowerCase().includes(part))).toBe(true);
        }
        expect(must(await suggest(bound.id, null, inIndia(hour))).now.dishes.every(({ dish }) => dish.veg_type === 'veg' && !dish.allergens.includes('peanut'))).toBe(true);
      }
    }
  });

  it('answers over HTTP, and only with a login', async () => {
    const ask = (token?: string) => GET(new Request('http://localhost/x', { headers: token ? { authorization: `Bearer ${token}` } : {} }), { params: Promise.resolve({}) });
    expect(await (await ask((await newUser()).token)).json()).toMatchObject({ ok: true, usual: [], now: { says: expect.stringContaining('in India') } });
    expect((await ask()).status).toBe(401);
  });
});
