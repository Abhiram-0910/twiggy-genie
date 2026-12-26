import { createHash, createHmac, randomBytes, randomUUID } from 'node:crypto';
import { and, count, desc, eq, gt } from 'drizzle-orm';
import { type ProfileInput, refuse, type Result } from '@/contract';
import { TEST_TOKEN_LIFETIME_END, TEST_TOKEN_WINDOW_MINUTES, TEST_TOKENS_PER_WINDOW } from '@/contract/policy';
import { db } from '@/db/client';
import { apiToken, user } from '@/db/schema';
import { authSecret } from './auth';
import { saveProfile } from './users';

/** The live link must work until 31 January 2027; one week is spare. */
const TOKENS_END = new Date(TEST_TOKEN_LIFETIME_END);
const WINDOW_MS = TEST_TOKEN_WINDOW_MINUTES * 60 * 1000;

export const newSecret = (prefix: string) => `${prefix}_${randomBytes(24).toString('base64url')}`;
export const hashSecret = (secret: string) => createHash('sha256').update(secret).digest('hex');

/** The token itself is returned once and stored nowhere; the table keeps only its hash. */
export async function createToken(userId: string, madeFrom: string | null = null, expiresAt = TOKENS_END) {
  const token = newSecret('twg');
  await db.insert(apiToken).values({
    token_hash: hashSecret(token), user_id: userId, made_from: madeFrom, expires_at: expiresAt,
  });
  return { token, expires_at: expiresAt.toISOString() };
}

/** Runs something with a token that lives two minutes at most and is gone afterwards. It never leaves the server. */
export async function withShortToken<T>(userId: string, run: (token: string) => Promise<T>): Promise<T> {
  const { token } = await createToken(userId, null, new Date(Date.now() + 2 * 60_000));
  try {
    return await run(token);
  } finally {
    await db.delete(apiToken).where(eq(apiToken.token_hash, hashSecret(token)));
  }
}

export async function findToken(token: string) {
  const [row] = await db.select({ userId: apiToken.user_id, expiresAt: apiToken.expires_at }).from(apiToken)
    .where(and(eq(apiToken.token_hash, hashSecret(token)), gt(apiToken.expires_at, new Date())));
  return row;
}

/** Names a key without saying anything about it: not its hash and no part of it. */
const idOf = (hash: string) => createHmac('sha256', authSecret).update(`key ${hash}`).digest('hex').slice(0, 20);
/** The keys that he made for assistants. Those that Genie needs for two minutes are none of them. */
async function ownTokens(userId: string) {
  const rows = await db.select({ hash: apiToken.token_hash, made: apiToken.created_at, until: apiToken.expires_at }).from(apiToken)
    .where(and(eq(apiToken.user_id, userId), gt(apiToken.expires_at, new Date()))).orderBy(desc(apiToken.created_at));
  return rows.filter(({ made, until }) => until.getTime() - made.getTime() > 60 * 60_000);
}
export async function listTokens(userId: string) {
  return { ok: true as const, keys: (await ownTokens(userId)).map(({ hash, made, until }) => ({ id: idOf(hash), made_at: made.toISOString(), expires_at: until.toISOString() })) };
}
export async function endToken(userId: string, id: string): Promise<Result<{ ended: string }>> {
  const found = (await ownTokens(userId)).find(({ hash }) => idOf(hash) === id);
  if (found) {
    const [ended] = await db.delete(apiToken).where(and(eq(apiToken.token_hash, found.hash), eq(apiToken.user_id, userId)))
      .returning({ userId: apiToken.user_id });
    if (ended) return { ok: true, ended: id };
  }
  return refuse('NOT_FOUND', 'There is no such key. It may have ended already.');
}

export async function revokeTokens(userId: string): Promise<number> {
  const gone = await db.delete(apiToken).where(eq(apiToken.user_id, userId)).returning({ hash: apiToken.token_hash });
  return gone.length;
}

/** A fresh user with this profile. It has no password, so nobody can log in as it on the web. */
export async function createTestUser(input: ProfileInput, address: string): Promise<Result<{ token: string }>> {
  const madeFrom = createHmac('sha256', authSecret).update(address).digest('hex');
  const [made] = await db.select({ tokens: count() }).from(apiToken)
    .where(and(eq(apiToken.made_from, madeFrom), gt(apiToken.created_at, new Date(Date.now() - WINDOW_MS))));
  if (made && made.tokens >= TEST_TOKENS_PER_WINDOW) {
    return refuse('RATE_LIMITED', `At most ${TEST_TOKENS_PER_WINDOW} test tokens in ${TEST_TOKEN_WINDOW_MINUTES} minutes. Try again later.`);
  }
  const id = randomUUID();
  await db.insert(user).values({ id, name: 'Test user', email: `${id}@eval.invalid` });
  await saveProfile(id, input);
  const { token } = await createToken(id, madeFrom);
  return { ok: true, token };
}
