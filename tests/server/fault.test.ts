import { DrizzleQueryError } from 'drizzle-orm/errors';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST as login } from '@/app/api/auth/[...all]/route';
import { POST as mcp } from '@/app/mcp/route';
import { db } from '@/db/client';
import { LOAD_MS } from '@/server/fault';
import { userRoute } from '@/server/http';
import { newUser, pick } from './helpers';
import { talk } from '../agent/fake';

const SECRET = 'person@example.invalid postgres://owner:hunter2@host/db';
/** As Postgres and Drizzle report it: the query and its values stand in the text. */
const broken = () => new DrizzleQueryError(`select "${SECRET}"`, [SECRET], Object.assign(new Error(SECRET), { code: '57P01' }));
const ID = /[0-9a-f]{8}/;
const idIn = (text: string) => text.match(new RegExp(`Request (${ID.source})`))?.[1];

let log: ReturnType<typeof vi.spyOn>;
const logged = () => log.mock.calls.flat().map(String).join('\n');
beforeEach(() => { log = vi.spyOn(console, 'error').mockImplementation(() => undefined); });
afterEach(() => vi.restoreAllMocks());

/** The answer carries the id that the log has, the log names class and code, and neither has a value. */
function expectSafe(answer: string, where: string) {
  const id = idIn(answer);
  expect(id).toBeTruthy();
  const line = logged().split('\n').find((entry: string) => entry.includes(`request=${id}`));
  expect(line).toContain(where);
  expect(line).toContain('DrizzleQueryError < Error 57P01');
  for (const text of [answer, logged()]) for (const part of [SECRET, 'hunter2', 'example.invalid']) expect(text).not.toContain(part);
}

describe('a fault of ours', () => {
  it('in an API route names the pattern of the route and not the id in it', async () => {
    const { token } = await newUser();
    const handler = userRoute(async () => { throw broken(); });
    const request = new Request('http://localhost/api/orders/ord_private', { headers: { authorization: `Bearer ${token}` } });
    const answer = await handler(request, { params: Promise.resolve({ id: 'ord_private' }) });
    expect(answer.status).toBe(503);
    expectSafe(await answer.text(), 'GET /api/orders/[id] failed.');
    expect(logged()).not.toMatch(new RegExp(`ord_private|${token}`));
  });

  it.each(['ord%20private', '%E0%A4%A', '%'])('in an API route hides an id however it is written: %s', async (id) => {
    const { token } = await newUser();
    const request = new Request(`http://localhost/api/orders/${id}`, { headers: { authorization: `Bearer ${token}` } });
    await userRoute(async () => { throw broken(); })(request, { params: Promise.resolve({ id }) });
    expect(logged()).toContain('GET /api/orders/[id] failed.');
  });

  it('in an MCP tool names the tool', async () => {
    const { token } = await newUser();
    vi.spyOn(db, 'transaction').mockRejectedValue(broken());
    const answer = await mcp(new Request('http://localhost/mcp', {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'add_to_cart', arguments: { dish_id: pick((_dish, open, city) => open && city === 'Bengaluru').id } } }),
    }));
    expectSafe(await answer.text(), 'MCP tool add_to_cart failed.');
    expect(logged()).not.toContain(token);
  });

  it('in the login library does not print the query with its values', async () => {
    vi.spyOn(db, 'select').mockImplementation(() => { throw broken(); });
    const answer = await login(new Request('http://localhost/api/auth/sign-in/email', {
      method: 'POST', headers: { 'content-type': 'application/json', origin: 'http://localhost' },
      body: JSON.stringify({ email: 'person@example.invalid', password: 'hunter2hunter2' }),
    }));
    expect(answer.status).toBe(503);
    expectSafe(await answer.text(), 'POST /api/auth/sign-in/email failed.');
  });

  it('of a model gives the status of the provider and an id to the user', async () => {
    const { send } = await talk();
    const { error } = await send('a masala dosa please', [Object.assign(new Error(SECRET), { name: 'AI_APICallError', statusCode: 429 })]);
    expect(error).toMatchObject({ code: 'MODEL_UNAVAILABLE' });
    expect(logged()).toContain(`request=${idIn(error!.message)} error=AI_APICallError HTTP 429`);
    expect(logged()).not.toContain(SECRET);
  });

  it('ends a call that only loads data after 12 seconds, and never one that changes something', async () => {
    const { token } = await newUser();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      let isInside = 0;
      const handler = userRoute(() => { isInside++; return new Promise(() => undefined); });
      const call = (method: string) => handler(new Request('http://localhost/api/cart', { method, headers: { authorization: `Bearer ${token}` } }), { params: Promise.resolve({}) });
      const [loads, changes] = [call('GET'), call('POST')];
      await vi.waitUntil(() => isInside === 2);
      await vi.advanceTimersByTimeAsync(LOAD_MS);
      const answer = await loads;
      expect(answer.status).toBe(503);
      expect(idIn(await answer.text())).toBeTruthy();
      expect(logged()).toMatch(/GET \/api\/cart failed\. request=[0-9a-f]{8} error=Error ETIMEDOUT/);
      await vi.advanceTimersByTimeAsync(LOAD_MS);
      expect(await Promise.race([changes, Promise.resolve('still at work')])).toBe('still at work');
    } finally {
      vi.useRealTimers();
    }
  });
});
