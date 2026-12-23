import { sql } from 'drizzle-orm';
import type { Db } from './client';

export type Fingerprints = Record<string, { columns: string[]; rows: number; hash: string }>;
type Rows<T> = { rows: T[] };

/** Number of rows and one hash over the content of every table. With `before`, only the columns that existed then are hashed. */
export async function fingerprints(db: Db, before?: Fingerprints): Promise<Fingerprints> {
  const { rows: tables } = await db.execute(sql`select table_name as name, array_agg(column_name::text order by column_name) as columns
    from information_schema.columns where table_schema = 'public' group by 1 order by 1`) as unknown as Rows<{ name: string; columns: string[] }>;
  const all: Fingerprints = {};
  for (const { name, columns: present } of tables) {
    const columns = before?.[name]?.columns ?? present;
    const { rows: [row] } = await db.execute(sql`select count(*)::int as rows, coalesce(md5(string_agg(line, '' order by line)), '') as hash
      from (select md5(jsonb_build_array(${sql.join(columns.map((column) => sql.identifier(column)), sql`, `)})::text) as line from ${sql.identifier(name)}) as lines`) as unknown as Rows<{ rows: number; hash: string }>;
    all[name] = { columns, ...row! };
  }
  return all;
}

/** One line for each table: new, unchanged or CHANGED. */
export const compare = (before: Fingerprints, after: Fingerprints): string[] => [...new Set([...Object.keys(before), ...Object.keys(after)])].map((name) => {
  const [old, now] = [before[name], after[name]];
  if (!now) return `${name}: GONE`;
  if (!old) return `${name}: new, ${now.rows} rows`;
  return old.hash === now.hash ? `${name}: ${now.rows} rows, unchanged` : `${name}: ${old.rows} -> ${now.rows} rows, CHANGED`;
});
