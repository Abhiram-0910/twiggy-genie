import { drizzle } from 'drizzle-orm/neon-serverless';
import { sql } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openPool } from '@/db/pool';
import { allStatements, FakeSocket, useFakeNeon } from './fake-neon';

const LIMITS = { idle: 200, connect: 100, query: 300 };
const open = () => openPool('postgres://a:b@fake.invalid/c', LIMITS);
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
async function timed(work: Promise<unknown>) {
  const start = Date.now();
  const error = await work.then(() => null, (reason: Error) => reason);
  return { error, ms: Date.now() - start };
}

beforeEach(() => {
  useFakeNeon();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => vi.restoreAllMocks());

describe('the database pool', () => {
  it('tries once more when a connection never opens, and sends the statement once', async () => {
    FakeSocket.next = ['closed'];
    const { error, ms } = await timed(open().query('select 1'));
    expect(error).toBeNull();
    expect(ms).toBeLessThan(LIMITS.connect * 2);
    expect(allStatements()).toEqual(['select 1']);
    expect(FakeSocket.all[0]!.isClosed).toBe(true);
  });

  it('gives up after the second one', async () => {
    FakeSocket.next = ['closed', 'closed'];
    const { error, ms } = await timed(open().query('select 1'));
    expect(error).toMatchObject({ cause: { code: 'ETIMEDOUT' } });
    expect(ms).toBeLessThan(LIMITS.connect * 3);
    expect(allStatements()).toEqual([]);
  });

  it('is not used up by connections that never open', async () => {
    const pool = open();
    FakeSocket.next = Array(12).fill('closed');
    await Promise.all(Array.from({ length: 6 }, () => timed(pool.query('select 1'))));
    FakeSocket.next = [];
    expect((await timed(pool.query('select 2'))).error).toBeNull();
    expect(pool.totalCount).toBeLessThanOrEqual(5);
  });

  it('takes a new connection when the old one lay idle while the timers stood still', async () => {
    const pool = open();
    await pool.query('select 1');
    FakeSocket.all[0]!.mood = 'silent';
    const later = Date.now() + 60_000;
    vi.spyOn(Date, 'now').mockImplementation(() => later);
    const start = performance.now();
    await pool.query('select 2');
    expect(performance.now() - start).toBeLessThan(LIMITS.connect);
    expect(FakeSocket.all.map((socket) => socket.statements)).toEqual([['select 1'], ['select 2']]);
  });

  it('closes idle connections, and uses a fresh one again', async () => {
    const pool = open();
    await pool.query('select 1');
    await pool.query('select 2');
    expect(FakeSocket.all).toHaveLength(1);
    await wait(LIMITS.idle * 1.5);
    expect(pool.totalCount).toBe(0);
    expect(FakeSocket.all[0]!.isClosed).toBe(true);
  });

  it('never repeats a statement that was sent, and drops that connection', async () => {
    const pool = open();
    FakeSocket.next = ['silent'];
    const { error } = await timed(pool.query('insert 1'));
    expect(error?.message).toMatch(/timeout/);
    expect(allStatements()).toEqual(['insert 1']);
    expect((await timed(pool.query('select 2'))).error).toBeNull();
  });

  it('does not give the next caller the connection of a transaction that went silent', async () => {
    const pool = open();
    FakeSocket.next = ['silent'];
    const db = drizzle({ client: pool });
    const placed = vi.fn(async () => undefined);
    expect((await timed(db.transaction(placed))).error).not.toBeNull();
    expect(placed).not.toHaveBeenCalled();
    const { error, ms } = await timed(db.execute(sql`select 2`));
    expect(error).toBeNull();
    expect(ms).toBeLessThan(LIMITS.connect);
    expect(allStatements().filter((text) => text.startsWith('begin'))).toHaveLength(1);
  });
});
