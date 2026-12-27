import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { expect, it } from 'vitest';
import { compare, fingerprints } from '@/db/fingerprint';
import * as schema from '@/db/schema';
import { seed } from '@/db/seed';

it('the migrations since 0004 change no row that was there, and a changed row would be noticed', async () => {
  const old = mkdtempSync(join(tmpdir(), 'migrations-'));
  cpSync('drizzle', old, { recursive: true });
  const journal = JSON.parse(readFileSync(join(old, 'meta/_journal.json'), 'utf8')) as { entries: unknown[] };
  writeFileSync(join(old, 'meta/_journal.json'), JSON.stringify({ ...journal, entries: journal.entries.slice(0, 4) }));
  const db = drizzle({ client: new PGlite(), schema });
  await migrate(db, { migrationsFolder: old });
  rmSync(old, { recursive: true });
  await seed(db);
  await db.execute(sql`insert into "user" (id, name, email, email_verified, created_at, updated_at) values ('u1', 'Test', 'test@example.com', false, now(), now())`);
  await db.execute(sql`insert into "order" (id, user_id, restaurant_id, confirmation_hash, receipt, placed_at) values ('o1', 'u1', 'R001', 'h1', '{"total": 92}', now())`);

  const before = await fingerprints(db);
  await migrate(db, { migrationsFolder: 'drizzle' });
  await seed(db);
  const lines = compare(before, await fingerprints(db, before));
  expect(lines).toContain('order: 1 rows, unchanged');
  expect(lines).toContain('dish: 3000 rows, unchanged');
  const added = ['delivery_feedback', 'group_cart', 'group_friend', 'group_item', 'oauth_access_token', 'oauth_client', 'oauth_client_assertion', 'oauth_client_resource', 'oauth_consent', 'oauth_refresh_token', 'oauth_resource', 'oauth_revocation', 'order_case', 'sent_mail'];
  expect(lines.filter((line) => line.includes('new'))).toEqual(added.map((table) => `${table}: new, 0 rows`));
  expect(lines.join()).not.toMatch(/CHANGED|GONE/);

  await db.execute(sql`update "order" set receipt = '{"total": 93}'`);
  expect(compare(before, await fingerprints(db, before))).toContain('order: 1 -> 1 rows, CHANGED');
});
