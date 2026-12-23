import { expect, it, vi } from 'vitest';
import { POST as add } from '@/app/api/cart/route';
import { POST as issueToken } from '@/app/api/eval/token/route';
import { GET as friendStatus } from '@/app/api/group/friend/route';
import { GET as linkStatus, POST as join } from '@/app/api/group/join/route';
import { POST as openGroup } from '@/app/api/group/route';

type Endpoint = (request: Request, context: { params: Promise<Record<string, never>> }) => Promise<Response>;
const HOUR = 60 * 60 * 1000;

function call(handler: Endpoint, path: string, input: { method?: string; bearer?: string; body?: object } = {}) {
  const headers = new Headers();
  if (input.bearer) headers.set('authorization', `Bearer ${input.bearer}`);
  if (input.body) headers.set('content-type', 'application/json');
  return handler(new Request(`http://localhost${path}`, {
    method: input.method, headers, body: input.body ? JSON.stringify(input.body) : undefined,
  }), { params: Promise.resolve({}) });
}

it('expires the group link at two hours and ends access for an existing friend', async () => {
  const issue = await call(issueToken, '/api/eval/token', {
    method: 'POST', body: { city: 'Bengaluru', diet: 'veg', allergens: [], budget: 2_000 },
  });
  expect(issue.status).toBe(200);
  const { token } = await issue.json();
  expect((await call(add, '/api/cart', {
    method: 'POST', bearer: token, body: { dish_id: 'D0001', quantity: 1 },
  })).status).toBe(200);
  vi.useFakeTimers({ toFake: ['Date'] });
  try {
    const openedAt = Date.now();
    const opened = await call(openGroup, '/api/group', { method: 'POST', bearer: token });
    expect(opened.status).toBe(200);
    const { link_token: link } = await opened.json();
    const active = await call(linkStatus, '/api/group/join', { bearer: link });
    expect(active.status).toBe(200);
    expect(Date.parse((await active.json()).expires_at)).toBe(openedAt + 2 * HOUR);
    const body = { diet: 'veg', name: 'Expiry guest' };
    const joined = await call(join, '/api/group/join', { method: 'POST', bearer: link, body });
    expect(joined.status).toBe(200);
    const { friend_key: friend } = await joined.json();
    vi.setSystemTime(openedAt + 2 * HOUR - 1);
    expect((await call(linkStatus, '/api/group/join', { bearer: link })).status).toBe(200);
    expect((await call(friendStatus, '/api/group/friend', { bearer: friend })).status).toBe(200);
    vi.setSystemTime(openedAt + 2 * HOUR);
    const madeUp = await call(linkStatus, '/api/group/join', { bearer: 'an-unissued-group-link' });
    const missing = await madeUp.json();
    expect(madeUp.status).toBe(404);
    expect(missing).toMatchObject({ ok: false, refusal: { code: 'NOT_FOUND' } });
    const expired = await call(linkStatus, '/api/group/join', { bearer: link });
    const lateJoin = await call(join, '/api/group/join', { method: 'POST', bearer: link, body });
    const formerFriend = await call(friendStatus, '/api/group/friend', { bearer: friend });
    for (const answer of [expired, lateJoin, formerFriend]) {
      expect(answer.status).toBe(404);
      expect(await answer.json()).toEqual(missing);
    }
  } finally {
    vi.useRealTimers();
  }
});
