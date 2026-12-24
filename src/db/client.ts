import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { drizzle } from 'drizzle-orm/neon-serverless';
import { openPool } from './pool';
import * as schema from './schema';

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;
export const isLocal = process.env.TWIGGY_DB === 'pglite';

async function open(): Promise<Db> {
  if (isLocal) return (await import('./local')).openLocal();
  // WebSocket pool, because placing an order needs a real transaction.
  return drizzle({ client: openPool(process.env.DATABASE_URL), schema });
}

// Next.js loads this module once per route bundle; the global keeps one database per process.
const cache = globalThis as { twiggyDb?: Promise<Db> };
export const db = await (cache.twiggyDb ??= open());
