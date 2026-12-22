import { createHash, createHmac, randomBytes, randomUUID } from 'node:crypto';
import { and, count, eq, gt } from 'drizzle-orm';
import { type ProfileInput, refuse, type Result } from '@/contract';
import { db } from '@/db/client';
import { apiToken, user } from '@/db/schema';
import { authSecret } from './auth';
import { saveProfile } from './users';

/** The live link must work until 31 January 2027; one week is spare. */
const TOKENS_END = new Date('2027-02-07T23:59:59+05:30');
/** A test run makes one token per task, 15 to 40. This allows several runs in a row. */
const TEST_TOKENS_PER_WINDOW = 120;
const WINDOW_MS = 10 * 60 * 1000;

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
    return refuse('RATE_LIMITED', `At most ${TEST_TOKENS_PER_WINDOW} test tokens in 10 minutes. Try again later.`);
  }
  const id = randomUUID();
  await db.insert(user).values({ id, name: 'Test user', email: `${id}@eval.invalid` });
  await saveProfile(id, input);
  const { token } = await createToken(id, madeFrom);
  return { ok: true, token };
}
