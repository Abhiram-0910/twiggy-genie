import { createHmac } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { db } from '@/db/client';
import { rateLimit } from '@/db/schema';
import { authSecret } from '@/server/auth';

const HOUR_MS = 60 * 60_000;

/**
 * Counts one more use of `key` in this hour and tells whether it is still within `max`. It uses the table of the login library, whose
 * clean-up deletes rows with an old `lastRequest`; so this holds the END of the hour, and a row stays exactly as long as it counts.
 */
async function within(key: string, max: number): Promise<boolean> {
  const now = Date.now();
  const over = sql`${rateLimit.lastRequest} <= ${now}`;
  const [row] = await db.insert(rateLimit).values({ id: key, key, count: 1, lastRequest: now + HOUR_MS }).onConflictDoUpdate({
    target: rateLimit.key,
    set: {
      count: sql`case when ${over} then 1 else ${rateLimit.count} + 1 end`,
      lastRequest: sql`case when ${over} then ${now + HOUR_MS} else ${rateLimit.lastRequest} end`,
    },
  }).returning({ count: rateLimit.count });
  return row!.count <= max;
}

/** Per user and per address. The address is kept only as a keyed hash, like for the test tokens. */
export async function voiceAllowed(what: 'live' | 'clean', userId: string, request: Request, max: { user: number; address: number }): Promise<boolean> {
  const address = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  const hash = createHmac('sha256', authSecret).update(address).digest('hex');
  return await within(`voice:${what}:user:${userId}`, max.user) && within(`voice:${what}:address:${hash}`, max.address);
}
