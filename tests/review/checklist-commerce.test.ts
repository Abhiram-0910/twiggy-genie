import { eq } from 'drizzle-orm';
import { describe, expect, it, vi } from 'vitest';
import { POST as auth } from '@/app/api/auth/[...all]/route';
import { GET as httpTrack } from '@/app/api/orders/[id]/route';
import { GET as stream } from '@/app/api/orders/[id]/stream/route';
import { OPTIONS, POST as mcp } from '@/app/mcp/route';
import { db } from '@/db/client';
import { account, dish } from '@/db/schema';
import { randomUUID } from 'node:crypto';
import { addToCart } from '@/server/cart';
import { catalog } from '@/server/catalog';
import { placeOrder, previewOrder } from '@/server/checkout';
import { createToken } from '@/server/tokens';
import { loadProfile, saveProfile } from '@/server/users';
import { must, newUser } from '../server/helpers';

const paneer = 'D0618';
const add = async (id: string, dishId = paneer, quantity = 1) => must(await addToCart(id, { dish_id: dishId, quantity, replace_cart: false }));
const preview = async (id: string) => must(await previewOrder(id, {}));

it('requires a new receipt when the checkout price changes', async () => {
  const { id } = await newUser();
  await add(id);
  const old = await preview(id);
  const oldPrice = old.receipt.total;
  try {
    await db.update(dish).set({ price: oldPrice + 1 }).where(eq(dish.id, paneer));
    expect(await placeOrder(id, old.confirmation_id)).toMatchObject({ ok: false, refusal: { code: 'CART_CHANGED' } });
    const current = await preview(id);
    expect(current.receipt.total).toBe(oldPrice + 1);
    expect(must(await placeOrder(id, current.confirmation_id)).total).toBe(oldPrice + 1);
  } finally {
    await db.update(dish).set({ price: oldPrice }).where(eq(dish.id, paneer));
  }
});

const baskets = {
  2000: [['D0175', 11], ['D0174', 2]],
  2001: [['D0025', 5], ['D0022', 1]],
} as const;

it.each([
  [2000, null, false], [2000, 2000, false], [2000, 1999, true],
  [2001, null, true], [2001, 2001, true],
] as const)('checks extra approval at ₹%s with budget %s', async (total, budget, needsApproval) => {
  const { id } = await newUser({ budget });
  for (const [dishId, quantity] of baskets[total]) await add(id, dishId, quantity);
  const bill = await preview(id);
  expect(bill.receipt).toMatchObject({ total, second_question: { needed: needsApproval } });
  const first = await placeOrder(id, bill.confirmation_id);
  if (!needsApproval) expect(must(first).total).toBe(total);
  else {
    expect(first).toMatchObject({ ok: false, refusal: { code: 'SECOND_CONFIRMATION_NEEDED' } });
    if (first.ok || !first.refusal.confirmation_id) throw new Error('No second confirmation');
    expect(must(await placeOrder(id, first.refusal.confirmation_id)).total).toBe(total);
  }
});

function mcpRequest(token: string, body: string) {
  return new Request('http://localhost/mcp', {
    method: 'POST', body, headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
  });
}

it('challenges expired tokens and distinguishes malformed JSON from authorization', async () => {
  const { id, token } = await newUser();
  const expired = await createToken(id, null, new Date(0));
  const unauthorized = await mcp(mcpRequest(expired.token, '{'));
  expect(unauthorized.status).toBe(401);
  expect(unauthorized.headers.get('www-authenticate')).toMatch(/Bearer/i);
  const invalid = await mcp(mcpRequest(token, '{'));
  expect(invalid.status).toBe(400);
  expect(await invalid.json()).toMatchObject({ error: { code: -32700 } });
});

it('ends an existing order stream after the account logs out and refuses a replacement user', async () => {
  const login = await auth(new Request('http://localhost/api/auth/sign-up/email', {
    method: 'POST', headers: { 'content-type': 'application/json', origin: 'http://localhost' },
    body: JSON.stringify({ name: 'Stream check', email: 'stream-check@fixture.invalid', password: 'local fixture password' }),
  }));
  expect(login.status).toBe(200);
  const cookie = login.headers.getSetCookie().map((value) => value.split(';')[0]).join('; ');
  const { user } = await login.json();
  await saveProfile(user.id, { city: 'Bengaluru', diet: 'veg', allergens: [], budget: null, address: null });
  await add(user.id);
  const placed = must(await placeOrder(user.id, (await preview(user.id)).confirmation_id));
  const url = `http://localhost/api/orders/${placed.order_id}/stream`;
  const context = { params: Promise.resolve({ id: placed.order_id }) };
  const started = await stream(new Request(url, { headers: { cookie } }), context);
  expect(started.status).toBe(200);
  const reader = started.body!.getReader();
  try {
    expect(new TextDecoder().decode((await reader.read()).value)).toContain(placed.order_id);
    expect((await auth(new Request('http://localhost/api/auth/sign-out', { method: 'POST', headers: { cookie, origin: 'http://localhost' } }))).status).toBe(200);
    expect((await stream(new Request(url, { headers: { cookie } }), context)).status).toBe(401);
    const another = await newUser();
    expect((await stream(new Request(url, { headers: { authorization: `Bearer ${another.token}` } }), context)).status).toBe(404);
    expect((await reader.read()).done).toBe(true);
  } finally {
    await reader.cancel();
  }
}, 12_000);

// Inventory facts for the exact-boundary checkout cases above are from the supplied catalogue.
describe('checkout fixtures', () => {
  it.each([2000, 2001] as const)('uses a seeded basket totalling ₹%s', (total) => {
    expect(baskets[total].reduce((sum, [id, qty]) => sum + catalog.dishes.find((item) => item.id === id)!.price * qty, 0)).toBe(total);
  });
});


it('allows preflight and MCP authorization headers only for the local Inspector origin', async () => {
  const allowed = 'http://localhost:6274';
  const headers = { origin: allowed, 'access-control-request-method': 'POST', 'access-control-request-headers': 'authorization,content-type,mcp-protocol-version,mcp-method' };
  const preflight = OPTIONS(new Request('http://localhost/mcp', { method: 'OPTIONS', headers }));
  expect(preflight.status).toBe(204);
  expect(preflight.headers.get('access-control-allow-origin')).toBe(allowed);
  expect(preflight.headers.get('access-control-allow-headers')).toMatch(/Authorization.*MCP-Protocol-Version.*Mcp-Method/);
  expect(preflight.headers.has('access-control-allow-credentials')).toBe(false);
  expect(OPTIONS(new Request('http://localhost/mcp', { method: 'OPTIONS', headers: { ...headers, origin: 'https://example.invalid' } })).status).toBe(403);
  const unauthorized = await mcp(new Request('http://localhost/mcp', { method: 'POST', headers }));
  expect(unauthorized.status).toBe(401);
  expect(unauthorized.headers.get('access-control-allow-origin')).toBe(allowed);
  expect(unauthorized.headers.get('access-control-expose-headers')).toContain('WWW-Authenticate');
});

it.each([
  ['Peanuts', ['peanut']], [' peanut ', ['peanut']], ['groundnut', ['peanut']],
  ['milk', ['dairy']], ['eggs', ['egg']], ['prawns', ['shellfish']], ['nuts', ['peanut', 'tree_nut']],
])('normalizes the allergy %j on token creation and profile save', async (input, expected) => {
  const tokenUser = await newUser({ allergens: [input] });
  expect((await loadProfile(tokenUser.id))?.allergens).toEqual(expected);
  const other = await newUser();
  await saveProfile(other.id, { city: 'Bengaluru', diet: 'nonveg', allergens: [input], address: null, budget: null });
  expect((await loadProfile(other.id))?.allergens).toEqual(expected);
});

it('refuses a million portions and keeps a supplied user_id from selecting another cart', async () => {
  const own = await newUser();
  const other = await newUser();
  await add(other.id);
  const call = (name: string, args: object) => mcp(mcpRequest(own.token, JSON.stringify({
    jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args },
  })));
  const unpack = async (response: Response) => {
    const body = await response.text();
    return JSON.parse(body.startsWith('event:') ? body.split('\n').find((line) => line.startsWith('data: '))!.slice(6) : body);
  };
  expect(await unpack(await call('add_to_cart', { dish_id: paneer, quantity: 1_000_000 }))).toMatchObject({
    result: { isError: true, content: [{ text: expect.stringMatching(/validation error.*quantity/i) }] },
  });
  expect(await unpack(await call('view_cart', { user_id: other.id }))).toMatchObject({
    result: { structuredContent: { ok: true, items: [], ignored_arguments: ['user_id'] } },
  });
});


it('reports the same status, placement time, countdown and transition history on MCP, HTTP and SSE', async () => {
  const { id, token } = await newUser();
  await add(id);
  const placed = must(await placeOrder(id, (await preview(id)).confirmation_id));
  const context = { params: Promise.resolve({ id: placed.order_id }) };
  const path = `http://localhost/api/orders/${placed.order_id}`;
  const headers = { authorization: `Bearer ${token}` };
  const stages = [[0, 'PLACED'], [60, 'ACCEPTED'], [90, 'PREPARING'], [150, 'OUT_FOR_DELIVERY'], [240, 'DELIVERED']] as const;
  const start = Date.parse(placed.placed_at);
  try {
    for (const [elapsed, status] of stages) {
      vi.setSystemTime(start + elapsed * 1_000 + 100);
      const http = await (await httpTrack(new Request(path, { headers }), context)).json();
      expect(http).toMatchObject({ status, placed_at: placed.placed_at, order_id: placed.order_id });
      expect(http.status_history).toEqual(stages.filter(([second]) => second <= elapsed).map(([second, stage]) => ({
        status: stage,
        reached_at: new Date(start + second * 1_000).toISOString(),
      })));
      const mcpResponse = await mcp(mcpRequest(token, JSON.stringify({
        jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'track_order', arguments: { order_id: placed.order_id } },
      })));
      const body = await mcpResponse.text();
      const json = JSON.parse(body.startsWith('event:') ? body.split('\n').find((line) => line.startsWith('data: '))!.slice(6) : body);
      expect(json.result.structuredContent).toEqual(http);
      const live = await stream(new Request(`${path}/stream`, { headers }), context);
      const reader = live.body!.getReader();
      try {
        const event = new TextDecoder().decode((await reader.read()).value);
        expect(JSON.parse(event.slice('data: '.length))).toEqual(http);
      } finally {
        await reader.cancel();
      }
    }
  } finally {
    vi.useRealTimers();
  }
});


it('rejects duplicate signup and stores a password hash for the original account', async () => {
  const email = `signup-${randomUUID()}@fixture.invalid`;
  const password = randomUUID();
  const signup = () => auth(new Request('http://localhost/api/auth/sign-up/email', {
    method: 'POST', headers: { 'content-type': 'application/json', origin: 'http://localhost' },
    body: JSON.stringify({ name: 'Signup check', email, password }),
  }));
  const original = await signup();
  expect(original.status).toBe(200);
  const { user } = await original.json();
  const duplicate = await signup();
  expect(duplicate.ok).toBe(false);
  expect(duplicate.status).toBeLessThan(500);
  const records = await db.select({ hash: account.password }).from(account).where(eq(account.userId, user.id));
  expect(records).toHaveLength(1);
  const hash = records[0]?.hash;
  expect(Boolean(hash) && hash !== password && !hash?.includes(password)).toBe(true);
});
