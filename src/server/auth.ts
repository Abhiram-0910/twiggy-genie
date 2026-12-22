import { randomBytes } from 'node:crypto';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { betterAuth } from 'better-auth';
import { db, isLocal } from '@/db/client';
import * as schema from '@/db/schema';

/** Local runs need no key: they get a random secret per process. Anywhere else a missing secret is an error. */
function readSecret(): string {
  if (process.env.BETTER_AUTH_SECRET) return process.env.BETTER_AUTH_SECRET;
  if (!isLocal) throw new Error('BETTER_AUTH_SECRET is not set');
  const cache = globalThis as { twiggySecret?: string };
  return (cache.twiggySecret ??= randomBytes(32).toString('hex'));
}

export const authSecret = readSecret();

export const auth = betterAuth({
  secret: authSecret,
  baseURL: process.env.BETTER_AUTH_URL,
  database: drizzleAdapter(db, { provider: 'pg', schema }),
  emailAndPassword: { enabled: true, minPasswordLength: 8 },
  // In the database, because serverless instances do not share memory. Active in production builds.
  rateLimit: { storage: 'database' },
});
