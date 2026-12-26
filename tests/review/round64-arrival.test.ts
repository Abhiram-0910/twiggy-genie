import { expect, it } from 'vitest';
import { GET as orders } from '@/app/api/orders/route';
import { POST as preview } from '@/app/api/orders/preview/route';
import { POST as place } from '@/app/api/orders/route';
import { serveMcp } from '@/server/mcp';
import { addToCart, updateCartItem } from '@/server/cart';
import { talk } from '../agent/fake';
import { must } from '../server/helpers';

const first = 'D0618';
const slower = 'D0611';
const ctx = { params: Promise.resolve({}) };
const line = (dish_id = first) => ({ dish_id, quantity: 1, replace_cart: false });
const tooSlow = { ok: false, refusal: { code: 'TOO_SLOW' } };

function tab(token: string) {
  const request = (path: string, body?: object) => new Request(`http://localhost/api/orders${path}`, {
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    ...(body && { method: 'POST', body: JSON.stringify(body) }),
  });
  return {
    preview: async () => (await preview(request('/preview', {}), ctx)).json(),
    place: async (confirmation_id: string) => (await place(request('', { confirmation_id }), ctx)).json(),
    orders: async () => (await orders(request(''), ctx)).json(),
  };
}

async function assistant(token: string, name: string, args: object = {}) {
  const response = await serveMcp(new Request('http://localhost/mcp', {
    method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }),
  }));
  const text = await response.text();
  const data = response.headers.get('content-type')?.includes('text/event-stream') ? text.match(/^data: (.+)$/m)?.[1] : text;
  expect(data).toBeTruthy();
  return JSON.parse(data!).result.structuredContent;
}

it('keeps an arrival limit at hand checkout, in a second tab and through MCP', async () => {
  const { user, send } = await talk();
  const browser = tab(user.token);
  const secondTab = tab(user.token);
  must(await addToCart(user.id, line()));
  const old = await secondTab.preview();
  const eta = old.receipt.delivery.eta_minutes as number;
  await send(`It must get here within ${eta - 1} minutes.`, ['Understood.']);
  expect(await browser.preview()).toMatchObject(tooSlow);
  expect(await secondTab.place(old.confirmation_id)).toMatchObject({ ok: false, refusal: { code: 'CART_CHANGED' } });
  expect(await assistant(user.token, 'preview_order', { max_eta_minutes: 300 })).toMatchObject(tooSlow);
  expect(await browser.orders()).toMatchObject({ orders: [] });
  await send(`Within ${eta} minutes.`, ['Understood.']);
  const allowed = await browser.preview();
  expect(allowed).toMatchObject({ ok: true, receipt: { delivery: { eta_minutes: eta } } });
  expect(await browser.place(allowed.confirmation_id)).toMatchObject({ ok: true });
  must(await addToCart(user.id, line(slower)));
  const next = await secondTab.preview();
  expect(next.ok).toBe(true);
  expect(next.receipt.delivery.eta_minutes).toBeGreaterThan(eta);
});

it('keeps a cap set before the cart is filled and clears it when the last line is removed', async () => {
  const { user, send } = await talk();
  await send('I need dinner within 5 minutes.', ['Understood.']);
  expect(await assistant(user.token, 'add_to_cart', line())).toMatchObject({ ok: true });
  expect(await tab(user.token).preview()).toMatchObject(tooSlow);
  must(await updateCartItem(user.id, { dish_id: first, quantity: 0 }));
  expect(await assistant(user.token, 'add_to_cart', line())).toMatchObject({ ok: true });
  expect(await tab(user.token).preview()).toMatchObject({ ok: true });
});

it('publishes the same per-dish ETA in the MCP menu, search result and a bill', async () => {
  const { user } = await talk();
  const search = await assistant(user.token, 'search_restaurants', { query: 'kadai paneer' });
  const restaurant = search.restaurants[0];
  const menu = await assistant(user.token, 'get_menu', { restaurant_id: restaurant.restaurant_id });
  const matches = restaurant.dishes as { dish_id: string; eta_minutes: number }[];
  for (const { dish_id, eta_minutes } of matches) {
    expect(eta_minutes).toBeGreaterThan(0);
    expect(menu.dishes).toEqual(expect.arrayContaining([expect.objectContaining({ dish_id, eta_minutes })]));
  }
  const one = matches[0]!;
  expect(await assistant(user.token, 'add_to_cart', line(one.dish_id))).toMatchObject({ ok: true });
  expect(await tab(user.token).preview()).toMatchObject({ receipt: { delivery: { eta_minutes: one.eta_minutes } } });
});
