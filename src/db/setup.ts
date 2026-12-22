import { Pool } from '@neondatabase/serverless';
import { drizzle } from 'drizzle-orm/neon-serverless';
import { migrate } from 'drizzle-orm/neon-serverless/migrator';
import * as schema from './schema';
import { seed } from './seed';

// npm run db:setup: brings the database in DATABASE_URL up to date. Run by hand, never by the app.
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set');
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const db = drizzle({ client: pool, schema });
await migrate(db, { migrationsFolder: 'drizzle' });
await seed(db);
await pool.end();
console.log('Database is migrated and seeded.');
