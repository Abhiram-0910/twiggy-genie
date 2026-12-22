import { eq } from 'drizzle-orm';
import { expect, it } from 'vitest';
import { db } from '@/db/client';
import { dish } from '@/db/schema';
import { INITIAL_PROFILE, reviewUser } from './local-api';

const SAFE_DISH = 'D0001';
const PEANUT_DISH = 'D0010';
type Api = Awaited<ReturnType<typeof reviewUser>>;

async function add(api: Api, dish_id = SAFE_DISH) {
  expect((await api('/api/cart', 'POST', { dish_id })).status).toBe(200);
}

async function preview(api: Api, limits = {}) {
  const response = await api('/api/orders/preview', 'POST', limits);
  expect(response.status).toBe(200);
  return response.body as { confirmation_id: string; receipt: { delivery: { eta_minutes: number } } };
}

function assertRefused(response: { status: number; body: unknown }, code: string) {
  expect(response).toMatchObject({ status: 409, body: { ok: false, refusal: { code } } });
}

it('refuses to preview a cart from the old city after the profile moves', async () => {
  const api = await reviewUser();
  await add(api);
  expect((await api('/api/profile', 'PUT', { ...INITIAL_PROFILE, city: 'Mumbai' })).status).toBe(200);

  const response = await api('/api/orders/preview', 'POST', {});
  expect({ status: response.status, code: response.body.refusal?.code }).toEqual({ status: 409, code: 'OUT_OF_AREA' });
});

it('keeps an old confirmation invalid after a profile edit is undone', async () => {
  const api = await reviewUser();
  await add(api);
  const { confirmation_id } = await preview(api);
  expect((await api('/api/profile', 'PUT', { ...INITIAL_PROFILE, diet: 'veg' })).status).toBe(200);
  expect((await api('/api/profile', 'PUT', INITIAL_PROFILE)).status).toBe(200);

  const response = await api('/api/orders', 'POST', { confirmation_id });
  const orders = await api('/api/orders', 'GET');
  expect({ status: response.status, code: response.body.refusal?.code, orderCount: orders.body.orders.length }).toEqual({
    status: 409, code: 'CART_CHANGED', orderCount: 0,
  });
});

it('does not place an order when catalog prep now puts it over the agreed ETA', async () => {
  const api = await reviewUser();
  await add(api);
  const shown = await preview(api);
  const { confirmation_id } = await preview(api, { max_eta_minutes: shown.receipt.delivery.eta_minutes });
  const where = eq(dish.id, SAFE_DISH);
  const [original] = await db.select({ prep: dish.prep_minutes }).from(dish).where(where);
  if (!original) throw new Error('Missing seed dish');

  try {
    await db.update(dish).set({ prep_minutes: original.prep + 5 }).where(where);
    const response = await api('/api/orders', 'POST', { confirmation_id });
    const orders = await api('/api/orders', 'GET');
    expect({ status: response.status, code: response.body.refusal?.code, orderCount: orders.body.orders.length }).toEqual({
      status: 409, code: expect.stringMatching(/^(TOO_SLOW|CART_CHANGED)$/), orderCount: 0,
    });
  } finally {
    await db.update(dish).set({ prep_minutes: original.prep }).where(where);
  }
});

it('rechecks the actual dish allergens at placement when metadata changes after preview', async () => {
  const api = await reviewUser({ allergens: ['peanut'] });
  await add(api);
  const { confirmation_id } = await preview(api);
  const where = eq(dish.id, SAFE_DISH);
  const [original] = await db.select({ allergens: dish.allergens }).from(dish).where(where);
  if (!original) throw new Error('Missing seed dish');

  try {
    await db.update(dish).set({ allergens: [...original.allergens, 'peanut'] }).where(where);
    assertRefused(await api('/api/orders', 'POST', { confirmation_id }), 'ALLERGEN_CONFLICT');
    expect((await api('/api/orders', 'GET')).body.orders).toEqual([]);
    expect((await api('/api/cart', 'GET')).body.items).toHaveLength(1);
  } finally {
    await db.update(dish).set({ allergens: original.allergens }).where(where);
  }
});

it('retains a rule from a refused preview and invalidates the previous confirmation', async () => {
  const api = await reviewUser();
  await add(api, PEANUT_DISH);
  const { confirmation_id } = await preview(api);

  assertRefused(await api('/api/orders/preview', 'POST', { exclude_allergens: ['peanut'] }), 'ALLERGEN_CONFLICT');
  assertRefused(await api('/api/orders/preview', 'POST', { diet: 'nonveg', exclude_allergens: [] }), 'ALLERGEN_CONFLICT');
  assertRefused(await api('/api/orders', 'POST', { confirmation_id }), 'CART_CHANGED');
  expect((await api('/api/orders', 'GET')).body.orders).toEqual([]);
  expect((await api('/api/cart', 'GET')).body.asked_for?.allergens).toEqual(['peanut']);
});

it('stores a rule from a refused add for an unknown dish while the cart has an item', async () => {
  const api = await reviewUser();
  await add(api);
  const response = await api('/api/cart', 'POST', { dish_id: 'D9999', exclude_allergens: ['peanut'] });
  expect(response).toMatchObject({ status: 404, body: { ok: false, refusal: { code: 'NOT_FOUND' } } });
  const cart = await api('/api/cart', 'GET');
  expect(cart.body.items).toEqual([expect.objectContaining({ dish_id: SAFE_DISH })]);
  expect(cart.body.asked_for?.allergens).toEqual(['peanut']);
});

it('persists one order when two different previews of the same cart are confirmed concurrently', async () => {
  const api = await reviewUser();
  await add(api);
  const first = await preview(api);
  const second = await preview(api);
  expect(first.confirmation_id !== second.confirmation_id).toBe(true);

  const outcomes = await Promise.all([first, second].map(({ confirmation_id }) =>
    api('/api/orders', 'POST', { confirmation_id }),
  ));
  expect(outcomes.map(({ status }) => status).sort()).toEqual([200, 409]);
  expect(outcomes.find(({ status }) => status === 409)?.body.refusal?.code).toBe('CART_CHANGED');
  expect((await api('/api/orders', 'GET')).body.orders).toHaveLength(1);
  expect((await api('/api/cart', 'GET')).body.items).toEqual([]);
});

it('keeps cart reads and item updates scoped to the authenticated owner', async () => {
  const a = await reviewUser();
  const b = await reviewUser();
  await add(b);
  expect((await a('/api/cart', 'GET')).body.items).toEqual([]);
  expect((await a('/api/cart', 'PATCH', { dish_id: SAFE_DISH, quantity: 0 })).status).toBe(404);
  expect((await b('/api/cart', 'GET')).body.items).toEqual([
    expect.objectContaining({ dish_id: SAFE_DISH, quantity: 1 }),
  ]);
});
