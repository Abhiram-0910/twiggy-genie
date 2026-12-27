import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/neon-serverless';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { GET as getCart } from '@/app/api/cart/route';
import { POST as signUp } from '@/app/api/auth/[...all]/route';
import { PUT as changeFriendItem } from '@/app/api/group/friend/items/route';
import { openPool } from '@/db/pool';
import { auth } from '@/server/auth';
import { allStatements, FakeSocket, useFakeNeon } from '../db/fake-neon';

const timing = { idle: 200, connect: 75, query: 200 };
const url = 'postgres://review:review@fixture.invalid/review';

vi.mock(import('@/db/client'), async () => {
  const { openPool } = await import('@/db/pool');
  const schema = await import('@/db/schema');
  return { db: drizzle({ client: openPool('postgres://review:review@fixture.invalid/review', { idle: 200, connect: 75, query: 200 }), schema }), isLocal: true };
});

// The login library writes the row of its one resource when it starts, over a connection of its own. That is no part of what is counted here.
beforeAll(async () => {
  useFakeNeon();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  await auth.$context;
});
beforeEach(() => {
  useFakeNeon();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => vi.restoreAllMocks());

it('retries acquisition before starting the transaction callback, and never after an unacknowledged write', async () => {
  FakeSocket.next = ['closed', 'answers'];
  const pool = openPool(url, timing);
  const db = drizzle({ client: pool });
  const write = vi.fn(async (tx: Parameters<Parameters<typeof db.transaction>[0]>[0]) => {
    FakeSocket.all.at(-1)!.mood = 'silent';
    await tx.execute(sql`insert into review_marker default values`);
  });
  try {
    await expect(db.transaction(write)).rejects.toThrow();
    expect(write).toHaveBeenCalledTimes(1);
    expect(FakeSocket.all).toHaveLength(2);
    expect(FakeSocket.all[0]?.statements).toEqual([]);
    expect(allStatements().filter((statement) => statement.startsWith('insert'))).toEqual(['insert into review_marker default values']);
    expect(allStatements().filter((statement) => statement.startsWith('begin'))).toHaveLength(1);
  } finally {
    await pool.end();
  }
});

it.each([
  { method: 'GET', path: '/api/cart', handle: getCart, body: undefined },
  { method: 'POST', path: '/api/auth/sign-up/email', handle: signUp, body: { email: 'freeze-outage@example.test', password: 'outage-review-only', name: 'Outage review' } },
  { method: 'PUT', path: '/api/group/friend/items', handle: changeFriendItem, body: { dish_id: 'D0618', quantity: 1 } },
])('returns an actionable 503 when $path cannot acquire a connection', async ({ method, path, handle, body }) => {
  FakeSocket.next = Array(10).fill('closed');
  const request = new Request(`http://localhost:3001${path}`, {
    method,
    headers: { authorization: 'Bearer fixture-only', 'content-type': 'application/json', origin: 'http://localhost:3001' },
    body: body && JSON.stringify(body),
  });
  const response = await handle(request, { params: Promise.resolve({}) });
  const result = await response.json();
  expect(response.status).toBe(503);
  expect(result.refusal ?? result).toMatchObject({ code: 'TEMPORARY_ERROR', message: expect.stringMatching(/Please try again\. \(Request [a-f0-9]{8}\)/) });
  expect(allStatements()).toEqual([]);
  expect(FakeSocket.all.length).toBeGreaterThanOrEqual(2);
});
