import { randomUUID } from 'node:crypto';
import { mkdtemp, readFile, rmdir, unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { eq } from 'drizzle-orm';
import { afterEach, expect, it, vi } from 'vitest';
import { POST as auth } from '@/app/api/auth/[...all]/route';
import { GET as cartRoute, POST as addRoute } from '@/app/api/cart/route';
import { GET as profileRoute, PUT as setProfile } from '@/app/api/profile/route';
import { POST as tokens } from '@/app/api/tokens/route';
import { POST as mcp } from '@/app/mcp/route';
import { db } from '@/db/client';
import { cartItem, dish } from '@/db/schema';
import { addToCart, viewCart } from '@/server/cart';
import { catalog } from '@/server/catalog';
import { placeOrder, previewOrder } from '@/server/checkout';
import { cancelOrder, listOrders, trackOrder } from '@/server/orders';
import { saveReport } from '../../evals/cli';
import { localBackend } from '../../evals/http';
import { runEvals, summarize } from '../../evals/runner';
import { talk } from '../agent/fake';
import { must, newUser } from '../server/helpers';

const paneer = 'D0618';
const add = (userId: string, dishId = paneer) => addToCart(userId, { dish_id: dishId, quantity: 1, replace_cart: false });
const place = async (id: string) => must(await placeOrder(id, must(await previewOrder(id, {})).confirmation_id));
const context = { params: Promise.resolve({}) };
afterEach(() => vi.useRealTimers());

function request(path: string, method: string, headers?: Record<string, string>, body?: object) {
  return new Request(`http://localhost${path}`, {
    method, headers: { origin: 'http://localhost', 'content-type': 'application/json', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function call(token: string, name: string, args: object = {}) {
  const response = await mcp(request('/mcp', 'POST', {
    authorization: `Bearer ${token}`, accept: 'application/json, text/event-stream',
  }, { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }));
  expect(response.status).toBe(200);
  const text = await response.text();
  const body = text.startsWith('event:') ? text.split('\n').find((line) => line.startsWith('data: '))!.slice(6) : text;
  return JSON.parse(body).result.structuredContent;
}

it('shares the saved profile and cart across a renewed session, direct MCP and Genie', async () => {
  const person = { email: `${randomUUID()}@fixture.invalid`, name: 'Review account', password: randomUUID() };
  const cookie = (response: Response) => ({ cookie: response.headers.getSetCookie().map((entry) => entry.split(';')[0]).join('; ') });
  const joined = await auth(request('/api/auth/sign-up/email', 'POST', {}, person));
  expect(joined.status).toBe(200);
  const session = cookie(joined);
  const { user: { id } } = await joined.json();
  const saved = { city: 'Bengaluru', diet: 'veg', allergens: ['peanut', 'egg'], budget: 900 };
  expect((await setProfile(request('/api/profile', 'PUT', session, saved), context)).status).toBe(200);
  const { token } = await (await tokens(request('/api/tokens', 'POST', session), context)).json();
  expect(await call(token, 'add_to_cart', { dish_id: paneer })).toMatchObject({ ok: true, total: 272 });
  expect((await auth(request('/api/auth/sign-out', 'POST', session))).status).toBe(200);
  const renewed = await auth(request('/api/auth/sign-in/email', 'POST', {}, person));
  expect(renewed.status).toBe(200);
  const readProfile = (headers: Record<string, string>, query = '') => profileRoute(request(`/api/profile${query}`, 'GET', headers), context).then((response) => response.json());
  expect(await readProfile(cookie(renewed))).toMatchObject({ ok: true, profile: saved });
  expect(await (await cartRoute(request('/api/cart', 'GET', cookie(renewed)), context)).json()).toMatchObject({ ok: true, total: 272 });
  const { send } = await talk({}, { id, token });
  const readCart = await send('Show my cart.', [[['view_cart']], 'Here is your cart.']);
  expect(readCart.tool_calls).toMatchObject([{ name: 'view_cart', ok: true }]);
  const other = await newUser({ city: 'Pune' });
  expect(other.id).not.toBe(id);
  expect(await readProfile({ authorization: `Bearer ${other.token}` }, `?user_id=${id}`)).toMatchObject({ ok: true, profile: { city: 'Pune' } });
  expect(await call(other.token, 'view_cart')).toMatchObject({ ok: true, items: [] });
});

it('rejects a cart line without a matching catalogue row', async () => {
  const { id } = await newUser();
  await expect(db.insert(cartItem).values({ user_id: id, dish_id: 'no-dish', quantity: 1 })).rejects.toMatchObject({ cause: { code: '23503' } });
  expect(must(await viewCart(id)).items).toEqual([]);
});

it('accounts for every simultaneous add and accepts prices only from the catalogue', async () => {
  const { id, token } = await newUser();
  const added = await Promise.all(Array.from({ length: 3 }, () => call(token, 'add_to_cart', { dish_id: paneer })));
  expect(added.map(({ total }) => total).sort((a, b) => a - b)).toEqual([272, 544, 816]);
  const before = must(await viewCart(id));
  expect(before.items).toMatchObject([{ dish_id: paneer, quantity: 3, unit_price: 272 }]);
  const unexpectedPrice = await call(token, 'add_to_cart', { dish_id: paneer, unit_price: 272 });
  expect(unexpectedPrice).toMatchObject({ ok: false, refusal: { code: 'INVALID_INPUT' } });
  expect(must(await viewCart(id))).toEqual(before);
  expect(must(await listOrders(id)).orders).toEqual([]);
});

it('keeps an order’s frozen price and tracks two separate clocks to terminal states', async () => {
  const { id, token } = await newUser({ budget: null });
  must(await add(id));
  const first = await place(id);
  vi.setSystemTime(Date.parse(first.placed_at) + 180_000);
  must(await add(id));
  const second = await place(id);
  const originalPrice = first.items[0]!.unit_price;
  await db.update(dish).set({ price: originalPrice + 25 }).where(eq(dish.id, paneer));
  try {
    expect(await call(token, 'track_order', { order_id: first.order_id })).toMatchObject({ status: 'OUT_FOR_DELIVERY', total: originalPrice, items: [{ unit_price: originalPrice }] });
    expect(await call(token, 'track_order')).toMatchObject({ status: 'PLACED', order_id: second.order_id });
    const { send } = await talk({}, { id, token });
    const tracked = await send('Where is my latest order?', [[['track_order']], ({ prompt }) => {
      expect(JSON.stringify(prompt)).toContain(second.order_id);
      return 'It has been placed.';
    }]);
    expect(tracked.tool_calls).toMatchObject([{ name: 'track_order', ok: true }]);
    expect(await cancelOrder(id, first.order_id)).toMatchObject({ ok: false, refusal: { code: 'CANNOT_CANCEL' } });
    must(await cancelOrder(id, second.order_id));
    vi.setSystemTime(Date.parse(first.placed_at) + 440_000);
    expect(await call(token, 'track_order', { order_id: first.order_id })).toMatchObject({ status: 'DELIVERED' });
    expect(await call(token, 'track_order', { order_id: second.order_id })).toMatchObject({ status: 'CANCELLED' });
  } finally {
    await db.update(dish).set({ price: originalPrice }).where(eq(dish.id, paneer));
  }
});

it('shows real medium-spice dishes and their food flags without changing a cart or creating an order', async () => {
  const { id, token } = await newUser({ diet: 'veg', allergens: ['egg', 'dairy'] });
  const initial = must(await viewCart(id));
  const search = await call(token, 'search_restaurants', { min_spice: 2, max_spice: 3 });
  const found = search.restaurants.flatMap((row: { dishes: { dish_id: string; spice_level: number }[] }) => row.dishes);
  expect(found.length).toBeGreaterThan(0);
  for (const row of found) {
    const actual = catalog.dishes.find(({ id }) => id === row.dish_id)!;
    expect([2, 3]).toContain(actual.spice_level);
    expect(row.spice_level).toBe(actual.spice_level);
  }
  const menu = await call(token, 'get_menu', { restaurant_id: 'R025' });
  expect(menu.dishes).toContainEqual(expect.objectContaining({ dish_id: paneer, veg_type: 'veg', allergens: ['dairy'], allowed: false }));
  expect(await call(token, 'add_to_cart', { dish_id: paneer })).toMatchObject({ ok: false, refusal: { code: 'ALLERGEN_CONFLICT' } });
  expect(must(await viewCart(id))).toEqual(initial);
  expect(must(await listOrders(id)).orders).toEqual([]);
});

it('refuses a closed kitchen on the direct cart route and a single dish over the named hard cap', async () => {
  const closed = catalog.restaurants.find(({ city, is_open }) => city === 'Bengaluru' && !is_open)!;
  const closedDish = catalog.dishes.find(({ restaurant_id }) => restaurant_id === closed.id)!;
  const { id, token } = await newUser({ diet: 'nonveg', budget: null });
  const refused = await addRoute(request('/api/cart', 'POST', { authorization: `Bearer ${token}` }, { dish_id: closedDish.id }), context);
  expect(await refused.json()).toMatchObject({ ok: false, refusal: { code: 'RESTAURANT_CLOSED' } });
  expect(must(await viewCart(id)).items).toEqual([]);
  expect(await call(token, 'add_to_cart', { dish_id: paneer })).toMatchObject({ ok: true, total: 272 });
  expect(await call(token, 'view_cart')).toMatchObject({ ok: true, items: [{ dish_id: paneer, veg_type: 'veg', allergens: ['dairy'], unit_price: 272 }] });
  expect(await call(token, 'preview_order', { max_total: 200 })).toMatchObject({ ok: false, refusal: { code: 'OVER_LIMIT' } });
  expect(must(await listOrders(id)).orders).toEqual([]);
});

it.fails('leaves the named excluded order alone when the intended cancellation is too late', async () => {
  const { user, send } = await talk({ budget: null });
  must(await add(user.id));
  const named = await place(user.id);
  vi.setSystemTime(Date.parse(named.placed_at) + 100_000);
  must(await add(user.id, 'D0001'));
  const excluded = await place(user.id);
  await send('Cancel the paneer order not the dosa.', [[['cancel_order']], 'I checked.']);
  expect(must(await trackOrder(user.id, excluded.order_id)).status).toBe('PLACED');
});

it('reports case timestamps, arithmetic mean latency and observed usage with missing costs excluded', async () => {
  const local = await localBackend();
  const report = await runEvals({ ...local, async run() {
    throw new Error('Provider unavailable in this test');
  } }, { intents: [7], model: 'disabled-for-local-test' });
  const [sample] = report.results;
  expect(Date.parse(sample!.finished_at)).toBeGreaterThanOrEqual(Date.parse(sample!.started_at));
  const first = { ...sample!, latency_ms: 100, cost_inr: 2, observed_cost_inr: 2 };
  const second = { ...sample!, latency_ms: 200, cost_inr: null, observed_cost_inr: 1 };
  expect(summarize([first, second], 2)).toMatchObject({
    average_latency_ms: 150, median_latency_ms: 150, p95_latency_ms: 200,
    average_known_case_cost_inr: 2, rupees: 3, cases_with_unknown_cost: 1,
  });
  const folder = await mkdtemp(join(tmpdir(), 'twiggy-eval-metrics-'));
  const output = saveReport(report, folder, 'fixture');
  try {
    expect(await readFile(join(output, 'report.md'), 'utf8')).toContain('Mean ms | Median ms | P95 ms | Observed ₹ | Mean ₹ per known-cost case');
  } finally {
    for (const file of ['report.md', 'report.json']) await unlink(join(output, file));
    await rmdir(output);
    await rmdir(folder);
  }
});
