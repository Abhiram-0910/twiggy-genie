import { Pool } from '@neondatabase/serverless';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { drizzle } from 'drizzle-orm/neon-serverless';
import { kindOf } from '@/server/fault';
import * as schema from './schema';

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;
export const isLocal = process.env.TWIGGY_DB === 'pglite';

async function open(): Promise<Db> {
  if (isLocal) return (await import('./local')).openLocal();
  // WebSocket pool, because placing an order needs a real transaction. Idle sockets close before Neon drops them.
  // Without query_timeout a query on a connection that died silently never ends. With it the pool drops that connection.
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 5, idleTimeoutMillis: 10_000, query_timeout: 10_000 });
  pool.on('error', (error: Error) => console.error('database connection lost:', kindOf(error)));
  return drizzle({ client: pool, schema });
}

// Next.js loads this module once per route bundle; the global keeps one database per process.
const cache = globalThis as { twiggyDb?: Promise<Db> };
export const db = await (cache.twiggyDb ??= open());
