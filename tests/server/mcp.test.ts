import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { describe, expect, it, vi } from 'vitest';
import { POST } from '@/app/mcp/route';
import { TOOLS } from '@/contract';
import { renameArguments } from '@/server/aliases';
import { catalog } from '@/server/catalog';
import { newUser, pick } from './helpers';

vi.mock('@/domain/eta', () => import('./standins/eta'));
vi.mock('@/domain/status', () => import('./standins/status'));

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
});

it('renames by tool, keeps the exact name and reads city names', () => {
  expect(renameArguments('track_order', { id: 12345 })).toEqual({ order_id: '12345' });
  expect(renameArguments('add_to_cart', { id: 'D0002', dish_id: 'D0001' })).toEqual({ dish_id: 'D0001' });
  expect(renameArguments('search_restaurants', { city: 'bangalore' })).toEqual({ city: 'Bengaluru' });
});
