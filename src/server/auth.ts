import { randomBytes } from 'node:crypto';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { betterAuth } from 'better-auth';
import { db, isLocal } from '@/db/client';
import * as schema from '@/db/schema';

/** Local runs and the build need no key: they get a random secret per process. A live server without one must not start. */
function readSecret(): string {
  if (process.env.BETTER_AUTH_SECRET) return process.env.BETTER_AUTH_SECRET;
  const isBuild = process.env.NEXT_PHASE === 'phase-production-build';
  if (!isLocal && !isBuild) throw new Error('BETTER_AUTH_SECRET is not set');
  const cache = globalThis as { twiggySecret?: string };
  return (cache.twiggySecret ??= randomBytes(32).toString('hex'));
}

export const authSecret = readSecret();

export const auth = betterAuth({
  secret: authSecret,
  baseURL: process.env.BETTER_AUTH_URL,
  // Next.js reports 127.0.0.1 as localhost, so a local run would refuse the sign-up at the address the browser shows. Never on the live server.
  ...(isLocal && { trustedOrigins: ['http://localhost:*', 'http://127.0.0.1:*'] }),
  database: drizzleAdapter(db, { provider: 'pg', schema }),
  emailAndPassword: { enabled: true, minPasswordLength: 8 },
  logger: { level: 'error', log: () => console.error('Authentication service reported an error.') },
  // In the database, because serverless instances do not share memory. Active in production builds.
  // "Who is logged in?" is asked on every page and has nothing to guess, so many people behind one address do not lock each other out.
  rateLimit: { storage: 'database', customRules: { '/get-session': false } },
});
