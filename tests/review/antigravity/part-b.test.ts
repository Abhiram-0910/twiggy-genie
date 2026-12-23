import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { POST as chatRoute } from '@/app/api/chat/route';
import { POST as issueToken } from '@/app/api/eval/token/route';
import { GET as friendGroup } from '@/app/api/group/friend/route';
import { GET as friendMenuRoute } from '@/app/api/group/friend/menu/route';
import { POST as joinGroupRoute } from '@/app/api/group/join/route';
import { DELETE as endGroupRoute, GET as hostGroup, POST as openGroupRoute } from '@/app/api/group/route';
import { POST as addCartRoute } from '@/app/api/cart/route';
import { GET as listOrdersRoute, POST as placeOrderRoute } from '@/app/api/orders/route';
import { POST as previewOrderRoute } from '@/app/api/orders/preview/route';
import { GET as profileRoute, PUT as saveProfileRoute } from '@/app/api/profile/route';
import { GET as menuRoute } from '@/app/api/restaurants/[id]/menu/route';
import { catalog } from '@/server/catalog';
import { pick } from '../../server/helpers';

type Handler = (request: Request, context: { params: Promise<Record<string, string>> }) => Promise<Response>;

const req = (
  handler: Handler,
  path: string,
  opts: { method?: string; bearer?: string; cookie?: string; body?: object; params?: Record<string, string> } = {},
) => {
  const headers = new Headers();
  if (opts.bearer) headers.set('authorization', `Bearer ${opts.bearer}`);
  if (opts.cookie) headers.set('cookie', opts.cookie);
  if (opts.body) headers.set('content-type', 'application/json');
  return handler(
    new Request(`http://127.0.0.1:3022${path}`, {
      method: opts.method ?? 'GET',
      headers,
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    }),
    { params: Promise.resolve(opts.params ?? {}) },
  );
};

async function evalUser(profile: object) {
  const res = await req(issueToken as Handler, '/api/eval/token', { method: 'POST', body: profile });
  expect(res.status).toBe(200);
  return ((await res.json()) as { token: string }).token;
}

describe('Part B: other people\'s data and shared accounts', () => {
  it('B1: a friend in a group cannot see host profile, address or orders', async () => {
    const dish = pick((d, open, city) => open && city === 'Bengaluru' && d.jain_friendly && !d.allergens.includes('peanut'));
    const hostToken = await evalUser({ city: 'Bengaluru', diet: 'jain', allergens: ['peanut'], budget: 1500 });
    const secretAddress = '42 Secret Host Lane, Indiranagar';
    await req(saveProfileRoute, '/api/profile', {
      method: 'PUT',
      bearer: hostToken,
      body: { city: 'Bengaluru', diet: 'jain', allergens: ['peanut', 'sesame'], budget: 1500, address: { text: secretAddress, lat: 12.97, lng: 77.64 } },
    });

    // Host places an order first so order history exists.
    await req(addCartRoute, '/api/cart', { method: 'POST', bearer: hostToken, body: { dish_id: dish.id, quantity: 1 } });
    const previewRes = await req(previewOrderRoute, '/api/orders/preview', { method: 'POST', bearer: hostToken, body: {} });
    const { confirmation_id } = (await previewRes.json()) as { confirmation_id: string };
    const orderRes = await req(placeOrderRoute, '/api/orders', { method: 'POST', bearer: hostToken, body: { confirmation_id } });
    const { order_id } = (await orderRes.json()) as { order_id: string };
    expect(order_id).toMatch(/^ord_/);

    // Host starts a new cart and opens a group order.
    await req(addCartRoute, '/api/cart', { method: 'POST', bearer: hostToken, body: { dish_id: dish.id, quantity: 1 } });
    const openRes = await req(openGroupRoute, '/api/group', { method: 'POST', bearer: hostToken });
    const { link_token } = (await openRes.json()) as { link_token: string };

    const joinRes = await req(joinGroupRoute, '/api/group/join', {
      method: 'POST',
      bearer: link_token,
      body: { name: 'Friend One', diet: 'nonveg', allergens: [] },
    });
    expect(joinRes.status).toBe(200);
    const joinJson = await joinRes.json();
    const friendKey = joinJson.friend_key as string;
    const friendText = JSON.stringify(joinJson);
    expect(joinJson.group.people[0].rules).toBeUndefined();
    expect(friendText).not.toContain(secretAddress);
    expect(friendText).not.toContain(order_id);
    expect(friendText).not.toContain('"diet":"jain"');
    expect(friendText).not.toContain('sesame');
    expect(friendText).not.toContain('1500');

    const friendGroupRes = await req(friendGroup, '/api/group/friend', { bearer: friendKey });
    const friendGroupJson = await friendGroupRes.json();
    const friendGroupText = JSON.stringify(friendGroupJson);
    expect(friendGroupJson.group.people[0].rules).toBeUndefined();
    expect(friendGroupText).not.toContain(secretAddress);
    expect(friendGroupText).not.toContain(order_id);
    expect(friendGroupText).not.toContain('"diet":"jain"');
    expect(friendGroupText).not.toContain('peanut');

    // Friend menu uses friend's nonveg rules, not host's jain/peanut rules.
    const menuRes = await req(friendMenuRoute, '/api/group/friend/menu', { bearer: friendKey });
    const menuJson = (await menuRes.json()) as { dishes: { dish_id: string; allowed: boolean }[] };
    const meatInMenu = catalog.dishes.find((d) => d.restaurant_id === dish.restaurant_id && d.veg_type === 'nonveg');
    if (meatInMenu) {
      expect(menuJson.dishes.find((d) => d.dish_id === meatInMenu.id)?.allowed).toBe(true);
    }

    // Friend key and link token cannot call any userRoute endpoint.
    for (const secret of [friendKey, link_token]) {
      expect((await req(profileRoute, '/api/profile', { bearer: secret })).status).toBe(401);
      expect((await req(listOrdersRoute, '/api/orders', { bearer: secret })).status).toBe(401);
      expect((await req(hostGroup, '/api/group', { bearer: secret })).status).toBe(401);
      expect((await req(endGroupRoute, '/api/group', { method: 'DELETE', bearer: secret })).status).toBe(401);
    }
  });

  it('B2: passing another user\'s chat_id to the menu route returns 404 without leaking rules', async () => {
    const userA = await evalUser({ city: 'Bengaluru', diet: 'nonveg', allergens: [], budget: 1000 });
    const userB = await evalUser({ city: 'Bengaluru', diet: 'nonveg', allergens: [], budget: 1000 });
    const chatId = randomUUID();
    // User A creates a chat banning peanut & veg.
    const chatRes = await req(chatRoute, '/api/chat', {
      method: 'POST',
      bearer: userA,
      body: { id: chatId, message: 'no peanuts, I am vegetarian' },
    });
    expect(chatRes.status).toBe(200);
    await chatRes.text(); // consume stream so closeChat persists state

    const peanutDish = pick((d, open, city) => open && city === 'Bengaluru' && d.allergens.includes('peanut'));
    const stolen = await req(menuRoute, `/api/restaurants/${peanutDish.restaurant_id}/menu?chat_id=${chatId}`, {
      bearer: userB,
      params: { id: peanutDish.restaurant_id },
    });
    const missing = await req(menuRoute, `/api/restaurants/${peanutDish.restaurant_id}/menu?chat_id=${randomUUID()}`, {
      bearer: userB,
      params: { id: peanutDish.restaurant_id },
    });
    expect(stolen.status).toBe(404);
    expect(missing.status).toBe(404);
    expect(await stolen.json()).toEqual(await missing.json());
  });
});
