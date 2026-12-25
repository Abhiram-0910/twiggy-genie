import { describe, expect, it, vi } from 'vitest';
import { GET as authGet, POST as authPost } from '@/app/api/auth/[...all]/route';
import * as cartRoute from '@/app/api/cart/route';
import { POST as evalToken } from '@/app/api/eval/token/route';
import * as profileRoute from '@/app/api/profile/route';
import * as tokenRoute from '@/app/api/tokens/[id]/route';
import * as tokensRoute from '@/app/api/tokens/route';
import { userRoute } from '@/server/http';
import { findToken, hashSecret, withShortToken } from '@/server/tokens';
import { newUser } from './helpers';

const none = { params: Promise.resolve({}) };
const request = (path: string, method: string, body?: unknown, headers: Record<string, string> = {}) => new Request(`http://localhost${path}`, {
  method, headers: { 'content-type': 'application/json', origin: 'http://localhost', ...headers }, body: body === undefined ? undefined : JSON.stringify(body),
});
const cookieOf = (response: Response) => response.headers.getSetCookie().map((cookie) => cookie.split(';')[0]).join('; ');

describe('sign-up, login and profile', () => {
  it('works with a session cookie from start to a cart', async () => {
    const person = { name: 'Asha', email: 'asha@example.com', password: 'correct horse battery' };
    expect((await authPost(request('/api/auth/sign-up/email', 'POST', person))).status).toBe(200);
    const wrong = await authPost(request('/api/auth/sign-in/email', 'POST', { ...person, password: 'wrong password' }));
    expect(wrong.status).toBe(401);
    const login = await authPost(request('/api/auth/sign-in/email', 'POST', person));
    const cookie = { cookie: cookieOf(login) };

    const empty = await profileRoute.GET(request('/api/profile', 'GET', undefined, cookie), none);
    expect(await empty.json()).toMatchObject({ refusal: { code: 'PROFILE_MISSING' } });
    const body = { city: 'Pune', diet: 'jain', allergens: ['Peanuts', 'sesame'], budget: 400, address: { text: 'FC Road, Pune', lat: 18.52, lng: 73.84 } };
    const saved = await profileRoute.PUT(request('/api/profile', 'PUT', body, cookie), none);
    expect((await saved.json()).profile).toMatchObject({ allergens: ['peanut'], unlabelled_allergies: ['sesame'], budget: 400 });
    expect((await cartRoute.GET(request('/api/cart', 'GET', undefined, cookie), none)).status).toBe(200);
  });

  it('lets nobody with a shared login lock out the next one', async () => {
    const person = { name: 'Shared', email: 'shared@example.com', password: 'known to everybody' };
    const cookie = { cookie: cookieOf(await authPost(request('/api/auth/sign-up/email', 'POST', person))) };
    const tries: [path: string, body: object][] = [
      ['change-password', { currentPassword: person.password, newPassword: 'mine alone now', revokeOtherSessions: true }], ['change-email', { newEmail: 'mine@example.com' }],
      ['delete-user', { password: person.password }], ['update-user', { name: 'Mine' }], ['revoke-sessions', {}], ['revoke-other-sessions', {}],
      ['request-password-reset', { email: person.email }], ['reset-password', { newPassword: 'mine alone now', token: 'x' }], ['link-social', { provider: 'google' }],
      ['change-password/', { currentPassword: person.password, newPassword: 'mine alone now' }], ['%63hange-password', { currentPassword: person.password, newPassword: 'mine alone now' }],
    ];
    for (const [path, body] of tries) expect((await authPost(request(`/api/auth/${path}`, 'POST', body, cookie))).status, path).toBe(404);
    expect((await authGet(request('/api/auth/list-sessions', 'GET', undefined, cookie))).status).toBe(404);
    expect((await authPost(request('/api/auth/sign-in/email', 'POST', person))).status).toBe(200);
  });

  it('refuses without a login and with a wrong body', async () => {
    expect((await cartRoute.GET(request('/api/cart', 'GET'), none)).status).toBe(401);
    const bearer = { authorization: `Bearer ${(await newUser()).token}` };
    const bad = await cartRoute.POST(request('/api/cart', 'POST', { dish_id: 'x' }, bearer), none);
    expect(bad.status).toBe(400);
  });

  it('lists the keys of a user without the key or its hash, and ends one; the key of somebody else is not found', async () => {
    const [{ token: own }, { token: foreign }] = [await newUser(), await newUser()];
    const [bearer, other] = [{ authorization: `Bearer ${own}` }, { authorization: `Bearer ${foreign}` }];
    const made = await (await tokensRoute.POST(request('/api/tokens', 'POST', undefined, bearer), none)).json();
    const answer = await (await tokensRoute.GET(request('/api/tokens', 'GET', undefined, bearer), none)).json();
    expect(answer.keys).toHaveLength(2);
    expect(Object.keys(answer.keys[0]).sort()).toEqual(['expires_at', 'id', 'made_at']);
    for (const token of [made.token, own]) for (const secret of [token, hashSecret(token), hashSecret(token).slice(0, 12)]) expect(JSON.stringify(answer)).not.toContain(secret);
    const end = async (id: string, who: Record<string, string>) => (await tokenRoute.DELETE(request(`/api/tokens/${id}`, 'DELETE', undefined, who), { params: Promise.resolve({ id }) })).status;
    const [newest] = answer.keys;
    expect(await end(newest.id, other)).toBe(404);
    expect(await end('made-up', bearer)).toBe(404);
    expect(await findToken(made.token)).toBeDefined();
    expect(await end(newest.id, bearer)).toBe(200);
    expect(await findToken(made.token)).toBeUndefined();
    expect(await findToken(own)).toBeDefined();
    expect(await end(newest.id, bearer)).toBe(404);
  });
  it('does not show the short key that Genie uses for one answer', async () => {
    const user = await newUser();
    const bearer = { authorization: `Bearer ${user.token}` };
    await withShortToken(user.id, async () => {
      expect((await (await tokensRoute.GET(request('/api/tokens', 'GET', undefined, bearer), none)).json()).keys).toHaveLength(1);
    });
  });
  it('ends all tokens of a user', async () => {
    const bearer = { authorization: `Bearer ${(await newUser()).token}` };
    const { token } = await (await tokensRoute.POST(request('/api/tokens', 'POST', undefined, bearer), none)).json();
    await tokensRoute.DELETE(request('/api/tokens', 'DELETE', undefined, bearer), none);
    expect((await cartRoute.GET(request('/api/cart', 'GET', undefined, { authorization: `Bearer ${token}` }), none)).status).toBe(401);
  });

  it('keeps request and database details out of both failures and logs', async () => {
    const { token } = await newUser();
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      const handler = userRoute(async () => { throw new Error('Database failure involving test-person@example.invalid'); });
      const response = await handler(request('/api/orders/private-order-id', 'GET', undefined, { authorization: `Bearer ${token}` }), { params: Promise.resolve({ id: 'private-order-id' }) });
      expect(response.status).toBe(503);
      const { refusal } = await response.json();
      expect(refusal).toMatchObject({ code: 'TEMPORARY_ERROR', message: expect.stringMatching(/^Something went wrong on our side\. Please try again\. \(Request [0-9a-f]{8}\)$/) });
      expect(log.mock.calls).toEqual([[`GET /api/orders/[id] failed. request=${refusal.message.slice(-9, -1)} error=Error`]]);
    } finally {
      log.mockRestore();
    }
  });
});

describe('POST /api/eval/token', () => {
  const profile = { diet: 'veg', allergens: ['peanut'], city: 'Bengaluru', budget: 500 };
  const make = (body: unknown, from: string) => evalToken(request('/api/eval/token', 'POST', body, { 'x-forwarded-for': from }));

  it('returns exactly { token }, a new one each time', async () => {
    const [a, b] = [await (await make(profile, '1.1.1.1')).json(), await (await make(profile, '1.1.1.1')).json()];
    expect(Object.keys(a)).toEqual(['token']);
    expect(a.token).not.toBe(b.token);
  });

  it.each([
    ['bangalore', 'Bengaluru'], ['BOMBAY', 'Mumbai'], ['Madras', 'Chennai'], ['new delhi', 'Delhi'], ['New Delhi', 'Delhi'], ['pune', 'Pune'],
  ])('reads the city %s as %s, and common allergen words', async (city, expected) => {
    const allergens = ['peanuts', 'milk', 'wheat', 'soya', 'eggs', 'prawns', 'fish'];
    const response = await make({ ...profile, city, allergens }, `city-${city}`);
    const { token } = await response.json();
    const saved = await (await profileRoute.GET(request('/api/profile', 'GET', undefined, { authorization: `Bearer ${token}` }), none)).json();
    expect(saved.profile).toMatchObject({
      city: expected, allergens: ['peanut', 'dairy', 'gluten', 'soy', 'egg', 'shellfish'], unlabelled_allergies: ['fish'],
    });
  });

  it('lets "nuts" block peanut and tree nut', async () => {
    const { token } = await (await make({ ...profile, allergens: ['Nuts'] }, 'nuts')).json();
    const saved = await (await profileRoute.GET(request('/api/profile', 'GET', undefined, { authorization: `Bearer ${token}` }), none)).json();
    expect(saved.profile.allergens).toEqual(['peanut', 'tree_nut']);
  });

  it('ignores a harmless extra field, so another caller is not locked out', async () => {
    expect((await make({ ...profile, name: 'Asha' }, 'extra')).status).toBe(200);
  });

  it('takes a profile without a budget and explains a wrong one', async () => {
    expect((await make({ ...profile, budget: undefined, city: 'Bangalore' }, '1.1.1.2')).status).toBe(200);
    expect((await make({ ...profile, diet: 'paleo' }, '1.1.1.2')).status).toBe(400);
    expect((await make('nonsense', '1.1.1.2')).status).toBe(400);
  });

  it('stops one address after 120 tokens and lets others go on', async () => {
    for (let i = 0; i < 120; i += 1) expect((await make(profile, '2.2.2.2')).status).toBe(200);
    expect((await make(profile, '2.2.2.2')).status).toBe(429);
    expect((await make(profile, '3.3.3.3')).status).toBe(200);
  });
});
