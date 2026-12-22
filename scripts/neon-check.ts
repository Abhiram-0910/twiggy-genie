import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { count, eq, inArray, sql } from 'drizzle-orm';
import { db } from '@/db/client';
import { apiToken, order, user } from '@/db/schema';
import { hashSecret } from '@/server/tokens';

// npm run neon:check: needs the app running on the same database, address in BASE_URL. It races real HTTP calls,
// counts the orders in the database, measures the first call after a pause, and deletes only the users it made.
const BASE = process.env.BASE_URL ?? 'http://localhost:3000';
const ROUNDS = 10;
const IDLE_MINUTES = Number(process.env.IDLE_MINUTES ?? 6);
const made: string[] = [];

type Facts = { ok: boolean; confirmation_id?: string; refusal?: { code: string } };

async function newUser() {
  const response = await fetch(`${BASE}/api/eval/token`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ city: 'Bengaluru', diet: 'nonveg', allergens: [], budget: 2000 }),
  });
  const { token } = await response.json() as { token: string };
  const [row] = await db.select({ id: apiToken.user_id }).from(apiToken).where(eq(apiToken.token_hash, hashSecret(token)));
  if (!row) throw new Error('The app writes to another database than this script reads');
  made.push(row.id);
  const connect = async () => {
    const client = new Client({ name: 'neon-check', version: '1' });
    await client.connect(new StreamableHTTPClientTransport(new URL('/mcp', BASE), { requestInit: { headers: { authorization: `Bearer ${token}` } } }));
    return async (name: string, args = {}) => (await client.callTool({ name, arguments: args })).structuredContent as Facts;
  };
  return { id: row.id, one: await connect(), two: await connect() };
}

/** Two place_order calls at the same moment, with the same id or with two ids of the same cart. */
async function race(sameId: boolean) {
  const outcomes: Record<string, number> = {};
  for (let round = 0; round < ROUNDS; round++) {
    const { id, one, two } = await newUser();
    await one('add_to_cart', { dish_id: 'D0001' });
    const first = (await one('preview_order')).confirmation_id;
    const second = sameId ? first : (await two('preview_order')).confirmation_id;
    const answers = await Promise.all([one('place_order', { confirmation_id: first }), two('place_order', { confirmation_id: second })]);
    const [orders] = await db.select({ n: count() }).from(order).where(eq(order.user_id, id));
    const key = `${orders!.n} order(s): ${answers.map((a) => (a.ok ? 'ok' : a.refusal?.code)).sort().join(' + ')}`;
    outcomes[key] = (outcomes[key] ?? 0) + 1;
  }
  console.log(sameId ? 'same id twice:' : 'two ids, one cart:', outcomes);
}

async function timed(call: () => Promise<Facts>) {
  const start = performance.now();
  const { ok } = await call();
  return `${Math.round(performance.now() - start)} ms${ok ? '' : ' (refused)'}`;
}

try {
  await race(true);
  await race(false);
  if (IDLE_MINUTES > 0) {
    const { one } = await newUser();
    console.log('warm calls:', await timed(() => one('view_cart')), await timed(() => one('view_cart')), await timed(() => one('view_cart')));
    await new Promise((done) => setTimeout(done, IDLE_MINUTES * 60_000));
    console.log(`first call after ${IDLE_MINUTES} idle minutes:`, await timed(() => one('view_cart')));
    console.log('next calls:', await timed(() => one('view_cart')), await timed(() => one('view_cart')));
    const { rows } = await db.execute(sql`select round(extract(epoch from now() - pg_postmaster_start_time())) as age`) as unknown as { rows: { age: string }[] };
    console.log(`the database server started ${rows[0]?.age} seconds ago`);
  }
} finally {
  const gone = made.length ? await db.delete(user).where(inArray(user.id, made)).returning({ id: user.id }) : [];
  console.log(`made ${made.length} test users, deleted ${gone.length}`);
}
process.exit(0);
