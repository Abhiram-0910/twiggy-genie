import assert from 'node:assert/strict';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';

const base = new URL(process.env.HIDDEN_BASE_URL ?? 'http://127.0.0.1:3001');
// A deployed app keeps the users and orders of this suite, so its exact address must be named a second time.
assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(base.hostname) || process.env.HIDDEN_ALLOW_LIVE === base.origin,
  'Use an isolated local app, or name the exact address in HIDDEN_ALLOW_LIVE too');

const required = [
  'search_restaurants', 'get_menu', 'add_to_cart', 'view_cart',
  'preview_order', 'place_order', 'track_order', 'cancel_order',
];

const spellings = {
  restaurant: ['restaurant_id', 'restaurantId', 'id'],
  dish: ['dish_id', 'dishId', 'item_id', 'itemId', 'id'],
  quantity: ['quantity', 'qty', 'count'],
  confirmation: ['confirmation_id', 'confirmationId', 'confirmation'],
  order: ['order_id', 'orderId', 'id'],
  query: ['query', 'search', 'name', 'q'],
  price: ['max_price', 'maxPrice', 'price_max', 'budget'],
  total: ['max_total', 'maxTotal', 'max_price', 'budget'],
};

export async function diner(test, profile = {}) {
  const issue = await fetch(new URL('/api/eval/token', base), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ city: 'Bengaluru', diet: 'nonveg', allergens: [], budget: 500, ...profile }),
    signal: AbortSignal.timeout(10_000),
  });
  assert.equal(issue.status, 200, 'the contest token endpoint issues a user');
  const { token } = await issue.json();
  assert.ok(typeof token === 'string' && token.length > 0, 'token was issued');

  const client = new Client({ name: 'independent-ordering-tests', version: '1.0.0' });
  test.after(() => client.close());
  await client.connect(new StreamableHTTPClientTransport(new URL('/mcp', base), {
    requestInit: { headers: { authorization: 'Bearer ' + token } },
  }));
  const listed = new Map();
  let cursor;
  do {
    const page = await client.listTools(cursor ? { cursor } : undefined);
    for (const tool of page.tools) listed.set(tool.name, tool.inputSchema);
    cursor = page.nextCursor;
  } while (cursor);
  for (const name of required) assert.ok(listed.has(name), 'tools/list advertises ' + name);

  function args(name, fields) {
    const advertised = listed.get(name)?.properties ?? {};
    return Object.fromEntries(Object.entries(fields).map(([key, value]) => {
      const field = (spellings[key] ?? [key]).find((candidate) => Object.hasOwn(advertised, candidate));
      assert.ok(field, name + ' advertises a field for ' + key);
      return [field, value];
    }));
  }

  async function call(name, input = {}) {
    let result;
    try {
      result = await client.callTool({ name, arguments: input });
    } catch (error) {
      if (error?.code === -32602 && typeof error.message === 'string') return { ok: false, problem: error.message };
      throw error;
    }
    const text = result.content.find((part) => part.type === 'text')?.text;
    let data = result.structuredContent;
    if (!data && text) {
      try { data = JSON.parse(text); } catch { data = undefined; }
    }
    return {
      ok: result.isError !== true && data?.ok !== false,
      data,
      problem: data?.refusal?.message ?? data?.message ?? (result.isError ? text : undefined),
    };
  }

  const tool = (name, fields = {}) => call(name, args(name, fields));
  return {
    call, args, tool,
    request: (path, init = {}) => fetch(new URL(path, base), {
      ...init, headers: { ...init.headers, authorization: 'Bearer ' + token },
      signal: init.signal ?? AbortSignal.timeout(10_000),
    }),
    search: (fields) => tool('search_restaurants', fields),
    menu: (id) => tool('get_menu', { restaurant: id }),
    add: (id, quantity = 1) => tool('add_to_cart', { dish: id, quantity }),
    cart: () => tool('view_cart'),
    preview: (fields) => tool('preview_order', fields),
    place: (id) => tool('place_order', id === undefined ? {} : { confirmation: id }),
    track: (id) => tool('track_order', id === undefined ? {} : { order: id }),
  };
}

export function accepted(result, operation) {
  assert.ok(result.ok, operation + ': ' + (result.problem ?? 'no success reported'));
  assert.ok(result.data && typeof result.data === 'object', operation + ' returns inspectable data');
  return result.data;
}

export function refused(result, operation) {
  assert.equal(result.ok, false, operation + ' must refuse');
  assert.ok(typeof result.problem === 'string' && result.problem.trim(), operation + ' must explain the refusal');
  return result.data;
}

export const confirmation = (data) => data?.confirmation_id ?? data?.confirmationId
  ?? data?.refusal?.confirmation_id ?? data?.refusal?.confirmationId;
export const orderId = (data) => data.order_id ?? data.orderId ?? data.id;
export const dishId = (data) => data.dish_id ?? data.dishId ?? data.id;
export const lines = (data) => data.items ?? data.receipt?.items;
export const cart = async (user) => {
  const items = lines(accepted(await user.cart(), 'view cart'));
  assert.ok(Array.isArray(items), 'view cart reports its lines');
  return items.map((item) => [dishId(item), item.quantity]);
};
export async function preview(user) {
  const data = accepted(await user.preview(), 'preview order');
  assert.ok(typeof confirmation(data) === 'string', 'preview provides an approval id');
  return data;
}
export async function noOrder(user) {
  const result = await user.track();
  refused(result, 'track latest with no order');
  assert.match(result.problem, /no (?:saved |placed )?orders?\b|order.{0,30}not found/i, 'latest-order lookup reports an empty history');
}
