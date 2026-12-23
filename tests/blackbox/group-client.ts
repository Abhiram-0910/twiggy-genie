import { expect } from 'vitest';
import type { Cart, Menu, Order, Preview } from '../../src/contract';
import { MCP_URL, type TestProfile } from './client';

type Actor = { request: (path: string, method?: string, data?: object) => Promise<Response> };
type Friend = { friend_key: string; group: object };

export const groupUrl = (path: string) => new URL(path, MCP_URL);

export function actor(bearer?: string): Actor {
  return {
    request(path, method = 'GET', body) {
      const headers = new Headers({ accept: 'application/json, text/event-stream' });
      if (bearer) headers.set('authorization', `Bearer ${bearer}`);
      if (body) headers.set('content-type', 'application/json');
      return fetch(groupUrl(path), { method, headers, body: body ? JSON.stringify(body) : undefined });
    },
  };
}

export async function accepted<T>(response: Response, operation: string): Promise<T> {
  expect(response.status, operation).toBe(200);
  const body = await response.json();
  expect(body?.ok, operation).toBe(true);
  return body as T;
}

export async function rejected(response: Response, status: number, code?: string) {
  expect(response.status).toBe(status);
  if (!code) return;
  const body = await response.json();
  expect(body).toMatchObject({ ok: false, refusal: { code } });
  return body;
}

export async function groupHost(profile: TestProfile = {}) {
  const response = await actor().request('/api/eval/token', 'POST', {
    city: 'Bengaluru', diet: 'veg', allergens: [], budget: 4_000, ...profile,
  });
  expect(response.status, 'make a fresh host').toBe(200);
  const { token } = await response.json() as { token?: string };
  if (!token) throw new Error('The eval route did not issue a host token');
  const host = actor(token);
  return {
    ...host, token,
    add: async (dishId: string, quantity = 1) => accepted<Cart>(
      await host.request('/api/cart', 'POST', { dish_id: dishId, quantity }), 'add a host dish',
    ),
    open: async () => accepted<{ link_token: string; group: object }>(
      await host.request('/api/group', 'POST'), 'open a group',
    ),
    cart: async () => accepted<Cart>(await host.request('/api/cart'), 'read the host cart'),
    preview: async () => accepted<Preview>(await host.request('/api/orders/preview', 'POST', {}), 'preview as host'),
    place: async (confirmationId: string) => accepted<Order>(await host.request(
      '/api/orders', 'POST', { confirmation_id: confirmationId },
    ), 'place as host'),
    orders: async () => (await accepted<{ orders: Order[] }>(await host.request('/api/orders'), 'read host orders')).orders,
  };
}

export async function join(linkToken: string, name: string, diet: string, allergens: string[] = []) {
  const result = await accepted<Friend>(await actor(linkToken).request('/api/group/join', 'POST', {
    name, diet, allergens,
  }), 'join as a friend');
  const friend = actor(result.friend_key);
  return {
    ...friend, group: result.group,
    menu: async () => accepted<Menu>(await friend.request('/api/group/friend/menu'), 'read the friend menu'),
    item: (dishId: string, quantity: number) => friend.request('/api/group/friend/items', 'PUT', { dish_id: dishId, quantity }),
  };
}
