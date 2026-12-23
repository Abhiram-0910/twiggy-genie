import { Pool } from '@neondatabase/serverless';
import { count, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/neon-serverless';
import { migrate } from 'drizzle-orm/neon-serverless/migrator';
import { compare, fingerprints } from './fingerprint';
import * as schema from './schema';
import { seed } from './seed';

// npm run db:setup: brings the database in DATABASE_URL up to date. Run by hand, never by the app.
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set');
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const db = drizzle({ client: pool, schema });
// Stops before touching a database that holds tables of something else.
const found = await db.execute<{ tables: string; ours: boolean }>(sql`select
  (select count(*) from information_schema.tables where table_schema = 'public') as tables,
  to_regclass('drizzle.__drizzle_migrations') is not null as ours`);
const { tables, ours } = found.rows[0]!;
console.log(`Tables before: ${tables}`);
if (Number(tables) > 0 && !ours) throw new Error('This database has tables that these migrations did not make');
const steps = async () => ours ? Number((await db.execute<{ n: string }>(sql`select count(*) as n from drizzle.__drizzle_migrations`)).rows[0]!.n) : 0;
const [before, stepsBefore] = [await fingerprints(db), await steps()];
await migrate(db, { migrationsFolder: 'drizzle' });
console.log(`Migrations: ${stepsBefore} before, ${ours ? await steps() : 'all'} now`);
await seed(db);
console.log(compare(before, await fingerprints(db, before)).join('\n'));
const rows = async (table: typeof schema.restaurant | typeof schema.dish | typeof schema.user) => (await db.select({ n: count() }).from(table))[0]!.n;
console.log(`Migrated and seeded: ${await rows(schema.restaurant)} restaurants, ${await rows(schema.dish)} dishes, ${await rows(schema.user)} users.`);
await pool.end();
