import { PGlite } from '@electric-sql/pglite';
import { Pool } from '@neondatabase/serverless';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { drizzle as drizzleNeon } from 'drizzle-orm/neon-serverless';
import { drizzle as drizzlePglite } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import * as schema from './schema';
import { seed } from './seed';

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;
export const isLocal = process.env.TWIGGY_DB === 'pglite';

async function open(): Promise<Db> {
  if (isLocal) {
    const db = drizzlePglite({ client: new PGlite(), schema });
    await migrate(db, { migrationsFolder: 'drizzle' });
    await seed(db);
    return db;
  }
  // WebSocket pool, because placing an order needs a real transaction. Idle sockets close before Neon drops them.
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 5, idleTimeoutMillis: 10_000 });
  pool.on('error', (error: Error) => console.error('database connection lost:', error.message));
  return drizzleNeon({ client: pool, schema });
}

// Next.js loads this module once per route bundle; the global keeps one database per process.
const cache = globalThis as { twiggyDb?: Promise<Db> };
export const db = await (cache.twiggyDb ??= open());
