import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { expect, it } from 'vitest';
import { z } from 'zod';
import { POST } from '@/app/mcp/route';
import { type SearchResult, type ToolName } from '@/contract';
import { catalog } from '@/server/catalog';
import { deliveryPoint, distanceKm, etaMinutes, travelMinutes } from '@/domain/eta';
import { loadProfile } from '@/server/users';
import { newUser } from '../server/helpers';

async function connect(token: string) {
  const client = new Client({ name: 'checklist', version: '1' });
  await client.connect(new StreamableHTTPClientTransport(new URL('http://localhost/mcp'), {
    fetch: (url, init) => POST(new Request(url, init)),
    requestInit: { headers: { authorization: `Bearer ${token}` } },
  }));
  return client;
}

it('advertises metadata and validates success and business refusal against each published output schema', async () => {
  const client = await connect((await newUser()).token);
  try {
    const { tools } = await client.listTools();
    expect(tools).toHaveLength(9);
    let confirmation: unknown;
    let order: unknown;
    const calls: [ToolName, () => Record<string, unknown>][] = [
      ['search_restaurants', () => ({})], ['get_menu', () => ({ restaurant_id: 'R001' })],
      ['add_to_cart', () => ({ dish_id: 'D0001' })], ['update_cart_item', () => ({ dish_id: 'D0001', quantity: 1 })],
      ['view_cart', () => ({})], ['preview_order', () => ({})],
      ['place_order', () => ({ confirmation_id: confirmation })], ['track_order', () => ({ order_id: order })],
      ['cancel_order', () => ({ order_id: order })],
    ];
    for (const [name, args] of calls) {
      const advertised = tools.find((tool) => tool.name === name)!;
      expect(advertised.title).toBeTruthy();
      expect(advertised.annotations).toMatchObject({ readOnlyHint: expect.any(Boolean), destructiveHint: expect.any(Boolean), idempotentHint: expect.any(Boolean) });
      const validate = z.fromJSONSchema(advertised.outputSchema as z.core.JSONSchema.JSONSchema);
      const result = await client.callTool({ name, arguments: args() });
      expect(result.structuredContent, name).toMatchObject({ ok: true });
      expect(validate.safeParse(result.structuredContent).success, name).toBe(true);
      if (name === 'preview_order') confirmation = (result.structuredContent as Record<string, unknown>).confirmation_id;
      if (name === 'place_order') order = (result.structuredContent as Record<string, unknown>).order_id;
      const refused = await client.callTool({ name, arguments: { ...args(), max_unknown: 2 } });
      expect(refused).toMatchObject({ isError: true, structuredContent: { ok: false, refusal: { code: 'INVALID_INPUT' } } });
      expect(validate.safeParse(refused.structuredContent).success, name).toBe(true);
    }
  } finally {
    await client.close();
  }
});

it('sorts the whole fitting catalogue before taking one restaurant', async () => {
  const user = await newUser({ diet: 'veg', allergens: ['peanut'] });
  const point = deliveryPoint(catalog.restaurants, (await loadProfile(user.id))!);
  const wanted = catalog.restaurants.filter(({ is_open, city }) => is_open && city === 'Bengaluru');
  const candidates = wanted.flatMap((restaurant) => catalog.dishes.filter((dish) =>
    dish.restaurant_id === restaurant.id && dish.veg_type === 'veg' && !dish.allergens.includes('peanut'))
    .map((dish) => ({ price: dish.price, eta: etaMinutes([dish.prep_minutes], travelMinutes(distanceKm(restaurant, point))), rating: dish.rating })));
  const client = await connect(user.token);
  try {
    for (const sort of ['price', 'eta', 'rating'] as const) {
      const result = await client.callTool({ name: 'search_restaurants', arguments: { sort, limit: 1 } });
      const found = result.structuredContent as SearchResult & { ok: boolean };
      expect(found.ok).toBe(true);
      expect(found.restaurants).toHaveLength(1);
      expect(found.fitting_dishes).toBe(candidates.length);
      const winner = found.restaurants[0]!.dishes[0]!;
      const expected = (sort === 'rating' ? Math.max : Math.min)(...candidates.map((dish) => dish[sort]));
      expect(sort === 'eta' ? winner.eta_minutes : winner[sort]).toBe(expected);
    }
  } finally {
    await client.close();
  }
});
