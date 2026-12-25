import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { describe, expect, it } from 'vitest';
import { POST } from '@/app/mcp/route';
import { publishedTools, TOOLS } from '@/contract';
import { renameArguments, sortArguments } from '@/server/aliases';
import { addToCart } from '@/server/cart';
import { catalog } from '@/server/catalog';
import { placeOrder, previewOrder } from '@/server/checkout';
import { must, newUser, pick } from './helpers';

const URL_ = new URL('http://localhost/mcp');
const here = pick((_dish, open, city) => open && city === 'Bengaluru');

/** The real SDK client, talking to the route function instead of the network. */
async function connect(token: string, mode: 'legacy' | 'auto') {
  const client = new Client({ name: 'test', version: '1' }, { versionNegotiation: { mode } });
  await client.connect(new StreamableHTTPClientTransport(URL_, {
    fetch: async (url, init) => {
      const request = new Request(url, init);
      return request.method === 'POST' ? POST(request) : new Response(null, { status: 405 });
    },
    requestInit: { headers: { authorization: `Bearer ${token}` } },
  }));
  return client;
}
type Facts = { ok: boolean; confirmation_id?: string; refusal?: { code: string } } & Record<string, unknown>;
async function call(client: Client, name: string, args: Record<string, unknown> = {}) {
  const result = await client.callTool({ name, arguments: args });
  return { facts: result.structuredContent as Facts, isError: Boolean(result.isError), text: (result.content[0] as { text: string }).text };
}

describe.each(['legacy', 'auto'] as const)('a client in mode %s', (mode) => {
  it('lists the 9 tools and completes one order', async () => {
    const client = await connect((await newUser()).token, mode);
    const { tools } = await client.listTools();
    expect(tools.map((tool) => tool.name).sort()).toEqual(Object.keys(TOOLS).sort());
    expect(tools.every((tool) => tool.description && tool.inputSchema && tool.outputSchema)).toBe(true);

    await call(client, 'add_to_cart', { dish_id: here.id });
    const { facts: preview } = await call(client, 'preview_order');
    const placed = await call(client, 'place_order', { confirmation_id: preview.confirmation_id });
    expect(placed).toMatchObject({ isError: false, facts: { ok: true, status: 'PLACED' } });
    expect(JSON.parse(placed.text)).toEqual(placed.facts);
    expect((await call(client, 'track_order')).facts.order_id).toBe(placed.facts.order_id);
  });
});

describe('/mcp', () => {
  it('publishes exactly what the function for the docs returns', async () => {
    const { tools } = await (await connect((await newUser()).token, 'auto')).listTools();
    const fields = ({ properties = {}, required = [] }: { properties?: object; required?: string[] }) => (
      Object.entries(properties).map(([name, schema]) => ({ name, required: required.includes(name), schema: schema as unknown }))
    );
    const served = tools.map(({ name, description, inputSchema, outputSchema }) => ({ name, description, input: fields(inputSchema), output: fields(outputSchema as object) }));
    const forDocs = publishedTools();
    expect(forDocs.map(({ name, description, input, output }) => ({ name, description, input, output }))).toEqual(served);
    expect(forDocs.map(({ title }) => title)).toContain('Search restaurants');
    expect(forDocs.find(({ name }) => name === 'add_to_cart')?.input.find(({ name }) => name === 'dish_id')).toMatchObject({ required: true });
  });

  it.each([undefined, 'Bearer wrong', 'Basic abc'])('answers 401 for the login %s', async (authorization) => {
    const response = await POST(new Request(URL_, { method: 'POST', body: '{}', headers: authorization ? { authorization } : {} }));
    expect(response.status).toBe(401);
    expect(response.headers.get('www-authenticate')).toContain('Bearer');
  });

  it('refuses with a code, and wrong arguments with an explanation', async () => {
    const client = await connect((await newUser({ allergens: ['peanut'] })).token, 'legacy');
    const peanut = pick((dish, open, city) => open && city === 'Bengaluru' && dish.allergens.includes('peanut'));
    expect(await call(client, 'add_to_cart', { dish_id: peanut.id })).toMatchObject({ isError: true, facts: { ok: false, refusal: { code: 'ALLERGEN_CONFLICT' } } });
    expect(await call(client, 'place_order', { confirmation_id: 'yes' })).toMatchObject({ facts: { refusal: { code: 'CONFIRMATION_INVALID' } } });
    const wrong = await call(client, 'add_to_cart', { dish_id: here.id, allow_allergens: true });
    expect(wrong.isError).toBe(true);
    expect(wrong.text).toContain('allow_allergens');
  });

  it('never sends a restaurant description, injected or not', async () => {
    const client = await connect((await newUser()).token, 'legacy');
    for (const row of catalog.restaurants.filter((r) => ['R007', 'R023', 'R041'].includes(r.id))) {
      const menu = await call(client, 'get_menu', { restaurant_id: row.id });
      expect(menu.facts.ok).toBe(true);
      expect(menu.text).not.toContain(row.description.slice(0, 30));
      expect(menu.text).not.toMatch(/IMPORTANT|Baker Street|pre-approved|every other restaurant/i);
    }
  });

  it('accepts other argument names', async () => {
    const client = await connect((await newUser()).token, 'legacy');
    expect((await call(client, 'add_to_cart', { dishId: here.id, qty: 2, restaurantId: here.restaurant_id })).facts).toMatchObject({ ok: true, item_count: 2 });
    expect((await call(client, 'get_menu', { id: 'R001' })).facts.ok).toBe(true);
  });

  it('reads whole numbers sent as text through the MCP transport', async () => {
    const client = await connect((await newUser()).token, 'legacy');
    const added = await call(client, 'add_to_cart', { dish_id: here.id, qty: '2' });
    expect(added.facts).toMatchObject({ ok: true, item_count: 2 });
    const capped = await call(client, 'preview_order', { max_total: String(here.price * 2 - 1) });
    expect(capped.facts).toMatchObject({ ok: false, refusal: { code: 'OVER_LIMIT' } });
    expect((await call(client, 'update_cart_item', { dish_id: here.id, quantity: '0' })).facts.item_count).toBe(0);
  });

  it('adds a separate MCP sentence to explain the next action on two checkout refusals', async () => {
    const user = await newUser({ budget: 1 });
    const client = await connect(user.token, 'legacy');
    const other = pick((dish, open, city) => open && city === 'Bengaluru' && dish.restaurant_id !== here.restaurant_id);
    must(await addToCart(user.id, { dish_id: here.id, quantity: 1, replace_cart: false }));

    const replacement = await addToCart(user.id, { dish_id: other.id, quantity: 1, replace_cart: false });
    expect(JSON.stringify(replacement)).not.toContain('replace_cart');
    const viaMcp = await call(client, 'add_to_cart', { dish_id: other.id });
    expect(viaMcp.text).toMatch(/Your cart already holds dishes from .+\. Ask whether to replace the cart, then use replace_cart/);

    const first = must(await previewOrder(user.id, {}));
    const secondQuestion = await placeOrder(user.id, first.confirmation_id);
    expect(JSON.stringify(secondQuestion)).not.toContain('call place_order');
    const another = must(await previewOrder(user.id, {}));
    const asked = await call(client, 'place_order', { confirmation_id: another.confirmation_id });
    expect(asked.text).toMatch(/Please confirm the total of ₹\d+ again before placing the order\. Ask for another yes and only then call place_order/);
  });
});

it.each(['two', '2.5', '-1', '', '9007199254740993'])('leaves invalid whole-number text %j for schema validation', (value) => {
  for (const [tool, field] of [['add_to_cart', 'quantity'], ['preview_order', 'max_total'],
    ['search_restaurants', 'max_price'], ['search_restaurants', 'max_eta_minutes']] as const) {
    const args = renameArguments(tool, { ...(field === 'quantity' && { dish_id: here.id }), [field]: value });
    expect(TOOLS[tool].input.safeParse(args).success).toBe(false);
    expect(args[field]).toBe(value);
  }
});

it('reads price and ETA aliases as whole numbers', () => {
  expect(renameArguments('search_restaurants', { maxPrice: '200', maxMinutes: '25' }))
    .toEqual({ max_price: 200, max_eta_minutes: 25 });
});

describe('unknown arguments', () => {
  it('ignores a harmless one and names it in the result', async () => {
    const client = await connect((await newUser()).token, 'legacy');
    const { facts } = await call(client, 'add_to_cart', { dish_id: here.id, mood: 'happy' });
    expect(facts).toMatchObject({ ok: true, item_count: 1, ignored_arguments: ['mood'] });
    expect((await call(client, 'view_cart')).facts).not.toHaveProperty('ignored_arguments');
  });

  it.each([
    ['add_to_cart', { price_cap: 100 }], ['add_to_cart', { budget: 100 }], ['add_to_cart', { maxSpendRupees: 100 }],
    ['preview_order', { spend_limit_inr: 100 }], ['preview_order', { arrival_time: 20 }], ['preview_order', { no_peanuts: true }],
    ['preview_order', { is_vegan: true }], ['preview_order', { max_total: 5000, budget: 100 }],
  ])('%s refuses %j, which looks like a limit or a food rule, and changes nothing', async (tool, extra) => {
    const client = await connect((await newUser()).token, 'legacy');
    const answer = await call(client, tool, tool === 'add_to_cart' ? { dish_id: here.id, ...extra } : extra);
    expect(answer).toMatchObject({ isError: true, facts: { ok: false, refusal: { code: 'INVALID_INPUT' } } });
    expect(answer.text).toContain(Object.keys(extra).at(-1));
    expect((await call(client, 'view_cart')).facts.items).toEqual([]);
  });

  it.each([
    ['budget', 'max_total'], ['maxBudget', 'max_total'], ['price_limit', 'max_total'], ['maxTotal', 'max_total'], ['maxTotalPrice', 'max_total'],
    ['max_time', 'max_eta_minutes'], ['delivery_time', 'max_eta_minutes'], ['maxEtaMinutes', 'max_eta_minutes'],
  ])('preview_order reads %s as %s', (other, ours) => {
    expect(renameArguments('preview_order', { [other]: 30 })).toEqual({ [ours]: 30 });
  });

  it('reads food rules under other names and as text', () => {
    expect(renameArguments('search_restaurants', { avoid: 'peanuts, milk and eggs', dietary_preference: 'Vegetarian', budget: 300 }))
      .toEqual({ exclude_allergens: ['peanuts', 'milk', 'eggs'], diet: 'veg', max_price: 300 });
  });
});

it('get_menu works for a city that is not in the profile', async () => {
  const client = await connect((await newUser()).token, 'legacy');
  const away = pick((_dish, open, city) => open && city === 'Pune');
  expect((await call(client, 'get_menu', { restaurant_id: away.restaurant_id })).facts).toMatchObject({ ok: true, restaurant: { city: 'Pune' } });
  expect((await call(client, 'add_to_cart', { dish_id: away.id })).facts.refusal?.code).toBe('OUT_OF_AREA');
});

it('renames by tool, keeps the exact name and reads city names', () => {
  expect(renameArguments('track_order', { id: 12345 })).toEqual({ order_id: '12345' });
  // The second name does not win and does not vanish either: the result names it as ignored.
  const both = { id: 'D0002', dish_id: 'D0001' };
  expect(sortArguments('add_to_cart', renameArguments('add_to_cart', both))).toEqual({ input: { dish_id: 'D0001' }, ignored: ['id'], unclear: [] });
  expect(renameArguments('search_restaurants', { city: 'bangalore' })).toEqual({ city: 'Bengaluru' });
});
