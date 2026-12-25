import type { Metadata } from 'next';
import { count } from 'drizzle-orm';
import { publishedTools } from '@/contract';
import { db, isLocal } from '@/db/client';
import { restaurant } from '@/db/schema';
import { catalog } from '@/server/catalog';
import { serveMcp } from '@/server/mcp';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Status',
  description: 'Live checks of web catalogue, database query, and MCP endpoint at the moment of opening. No uptime history is kept.',
};

type CheckResult = {
  name: string;
  ok: boolean;
  ms: number;
  detail: string;
};

async function runChecks(): Promise<{ checkedAt: string; checks: CheckResult[] }> {
  const checkedAt = new Date().toISOString();

  const webStart = performance.now();
  const webOk = catalog.restaurants.length > 0 && catalog.dishes.length > 0;
  const webCheck: CheckResult = {
    name: 'Web',
    ok: webOk,
    ms: Math.max(1, Math.round(performance.now() - webStart)),
    detail: `Catalogue loaded in memory (${catalog.restaurants.length} restaurants, ${catalog.dishes.length.toLocaleString('en-IN')} dishes).`,
  };

  const dbStart = performance.now();
  let dbCheck: CheckResult;
  try {
    const [row] = await db.select({ total: count() }).from(restaurant);
    const total = Number(row?.total ?? 0);
    dbCheck = {
      name: 'Database',
      ok: total === catalog.restaurants.length,
      ms: Math.max(1, Math.round(performance.now() - dbStart)),
      detail: `${isLocal ? 'PGlite (in-memory)' : 'Postgres (Neon)'} answered SELECT count(*) = ${total} restaurants.`,
    };
  } catch (err) {
    dbCheck = {
      name: 'Database',
      ok: false,
      ms: Math.max(1, Math.round(performance.now() - dbStart)),
      detail: err instanceof Error ? err.message : 'Database check failed.',
    };
  }

  const mcpStart = performance.now();
  let mcpCheck: CheckResult;
  try {
    const tools = publishedTools();
    const unauth = await serveMcp(new Request('http://localhost/mcp', { method: 'POST', body: '{}' }));
    const authGuardOk = unauth.status === 401;
    mcpCheck = {
      name: 'MCP',
      ok: tools.length === 9 && authGuardOk,
      ms: Math.max(1, Math.round(performance.now() - mcpStart)),
      detail: `${tools.length} tools published; unauthenticated POST /mcp answered HTTP ${unauth.status}.`,
    };
  } catch (err) {
    mcpCheck = {
      name: 'MCP',
      ok: false,
      ms: Math.max(1, Math.round(performance.now() - mcpStart)),
      detail: err instanceof Error ? err.message : 'MCP check failed.',
    };
  }

  return { checkedAt, checks: [webCheck, dbCheck, mcpCheck] };
}

export default async function StatusPage() {
  const { checkedAt, checks } = await runChecks();
  const allOk = checks.every((c) => c.ok);
  const ist = new Date(checkedAt).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    dateStyle: 'medium',
    timeStyle: 'medium',
  });

  return (
    <section className="site-wrap site-page">
      <div className="site-page-head">
        <h1 className="big">{allOk ? 'All systems responding' : 'A check failed'}</h1>
        <p className="site-lead">
          Live checks run on the server when this page loads. Checked at {ist} IST (<code>{checkedAt}</code>).
        </p>
      </div>

      <div className="site-grid-3">
        {checks.map((item) => (
          <div key={item.name} className="site-card">
            <div className="site-panel-head">
              <h2>{item.name}</h2>
              <span className={`site-badge ${item.ok ? 'site-badge-ok' : ''}`}>
                {item.ok ? `OK · ${item.ms} ms` : `Down · ${item.ms} ms`}
              </span>
            </div>
            <p className="soft">{item.detail}</p>
          </div>
        ))}
      </div>

      <p className="soft">
        No history is shown here because Twiggy does not record historical uptime. Refresh the page to run the checks again.
      </p>
    </section>
  );
}
