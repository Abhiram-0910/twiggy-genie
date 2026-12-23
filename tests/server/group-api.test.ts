import { describe, expect, it } from 'vitest';
import * as billRoute from '@/app/api/orders/[id]/bill/route';
import * as cartRoute from '@/app/api/cart/route';
import * as friendRoute from '@/app/api/group/friend/route';
import * as itemsRoute from '@/app/api/group/friend/items/route';
import * as menuRoute from '@/app/api/group/friend/menu/route';
import * as friendsRoute from '@/app/api/group/friends/[id]/route';
import * as joinRoute from '@/app/api/group/join/route';
import * as groupRoute from '@/app/api/group/route';
import { serveMcp } from '@/server/mcp';
import { newUser } from './helpers';

const params = (id = '') => ({ params: Promise.resolve({ id }) });
const ask = (method: string, bearer?: string, body?: unknown) => new Request('http://localhost/x', {
  method, headers: bearer ? { authorization: `Bearer ${bearer}` } : {}, body: body === undefined ? undefined : JSON.stringify(body),
});
const read = async (response: Response) => ({ status: response.status, body: await response.json() });

describe('group order over HTTP', () => {
  it('goes from the link to the bill', async () => {
    const { token } = await newUser();
    await cartRoute.POST(ask('POST', token, { dish_id: 'D0618' }), params());
    const { link_token } = (await read(await groupRoute.POST(ask('POST', token), params()))).body;
    expect((await read(await joinRoute.GET(ask('GET', link_token), params()))).body).toMatchObject({ ok: true, restaurant: { is_open: true } });
    const { friend_key } = (await read(await joinRoute.POST(ask('POST', link_token, { name: 'Ravi', diet: 'veg' }), params()))).body;
    expect((await read(await menuRoute.GET(ask('GET', friend_key), params()))).body.dishes).toHaveLength(25);
    const put = await read(await itemsRoute.PUT(ask('PUT', friend_key, { dish_id: 'D0618', quantity: 2 }), params()));
    expect(put.body.group.people[1]).toMatchObject({ name: 'Ravi', lines: [{ quantity: 2 }] });
    expect((await read(await groupRoute.GET(ask('GET', token), params()))).body.group.people[1].rules).toMatchObject({ diet: 'veg' });
    expect((await read(await friendsRoute.DELETE(ask('DELETE', token), params('1')))).body.group.people).toHaveLength(1);
    expect((await friendRoute.GET(ask('GET', friend_key), params())).status).toBe(404);
    expect((await billRoute.GET(ask('GET', token), params('ord_unknown'))).status).toBe(404);
  });

  it('gives a friend key no way into the API or /mcp, and a user token no way in as a friend', async () => {
    const { token } = await newUser();
    await cartRoute.POST(ask('POST', token, { dish_id: 'D0618' }), params());
    const { link_token } = (await read(await groupRoute.POST(ask('POST', token), params()))).body;
    const { friend_key } = (await read(await joinRoute.POST(ask('POST', link_token, { name: 'Ravi', diet: 'veg' }), params()))).body;
    for (const secret of [link_token, friend_key]) {
      expect((await cartRoute.GET(ask('GET', secret), params())).status).toBe(401);
      expect((await groupRoute.DELETE(ask('DELETE', secret), params())).status).toBe(401);
      expect((await serveMcp(ask('POST', secret, { jsonrpc: '2.0', id: 1, method: 'tools/list' }))).status).toBe(401);
    }
    expect((await friendRoute.GET(ask('GET', token), params())).status).toBe(404);
    expect((await friendRoute.GET(ask('GET'), params())).status).toBe(401);
    expect((await groupRoute.GET(ask('GET'), params())).status).toBe(401);
  });

  it.each([
    [{ name: '<b>x</b>', diet: 'veg' }], [{ name: 'a\nb', diet: 'veg' }], [{ name: '  ', diet: 'veg' }], [{ name: '...', diet: 'veg' }],
    [{ name: 'x'.repeat(41), diet: 'veg' }], [{ name: 'Ravi' }], [{ name: 'Ravi', diet: 'veg', budget: 5 }], ['nonsense'],
  ])('refuses to join with %j', async (body) => {
    const { token } = await newUser();
    await cartRoute.POST(ask('POST', token, { dish_id: 'D0618' }), params());
    const { link_token } = (await read(await groupRoute.POST(ask('POST', token), params()))).body;
    expect((await joinRoute.POST(ask('POST', link_token, body), params())).status).toBe(400);
  });
});
