import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Changelog',
  description: 'Real releases and recorded commits of Twiggy Genie across the India AI Open build window.',
};

const RELEASES = [
  {
    date: '25 December 2026',
    title: 'Company site, docs, and production split',
    items: [
      { commit: '6988170', text: 'Deployed production build to Vercel (region sin1) with Neon Postgres and cleaned repository commit history.' },
      { commit: 'a455224', text: 'Moved the ordering workspace to /order with #wish= handoff so / can host the company landing page.' },
      { commit: 'ad870f3', text: 'Exported publishedTools() from src/contract/published-tools.ts and verified byte-level parity against MCP tools/list.' },
      { commit: '614e623', text: 'Added GitHub Actions CI running lint, typecheck, unit tests, and build on every push and pull request.' },
      { commit: '582d772', text: 'Updated /assistants (6 tabs, Gemini CLI httpUrl, status table, troubleshooting), docs search & Markdown routes, /privacy, /terms, and /licence.' },
      { commit: '51668f7', text: 'Added public site pages (/how-it-works, /safety, /assistants, /docs, /evals, /status, /changelog, /about, /privacy, /terms), 404, sitemap, robots, llms.txt, and OG image.' },
    ],
  },
  {
    date: '24 December 2026',
    title: 'Guardrail locks, Haiku evals, and database timeouts',
    items: [
      { commit: '3295fc5', text: 'Simplified multi-language rule parsing for allergies, per-dish and whole-order price caps, and cart quantities.' },
      { commit: '298d076', text: 'Fourth Haiku 5.5 eval run: 33/40 sample intents and 8/8 multi-turn conversations passed with 0 broken rules and 0 unapproved orders (₹12.61).' },
      { commit: '112813b', text: 'Added query and stream timeouts around the Neon Postgres pool so silent sockets drop and reconnect.' },
      { commit: '3ae1da0', text: 'Locked add_to_cart against unrequested substitutes when a named dish breaks diet or allergen rules.' },
      { commit: '9bfa499', text: 'Prefixed unlabelled allergy notes with the food name so small phone screens never truncate which food is unlabelled.' },
    ],
  },
  {
    date: '23 December 2026',
    title: 'Group orders, four languages, and warm dark UI',
    items: [
      { commit: '8dd92c0', text: 'Added group orders (/group#<token>), time-of-day and usual suggestions (/api/suggestions), and browser voice input/output.' },
      { commit: '46b730d', text: 'Enforced user-named dish quantities and dropped unrequested cuisines in agent tool wrappers.' },
      { commit: '38fa71c', text: 'Added short request ids to server fault logs and public error messages while keeping database errors out of logs.' },
      { commit: 'e8c6b35', text: 'Added demo account seeding and closed Better Auth account-mutation routes for shared demo safety.' },
    ],
  },
  {
    date: '22 December 2026',
    title: 'Core commerce, 9-tool MCP server, and Genie',
    items: [
      { commit: 'dbe1ac8', text: 'Initial core contract, Drizzle schema, dataset seed (120 restaurants, 3,000 dishes), and checkDish() rules.' },
      { commit: 'd23c766', text: 'Shipped Better Auth login, Streamable HTTP /mcp endpoint with 9 tools, and SHA-256 confirmation ids.' },
      { commit: 'f9aa14c', text: 'Built Genie streaming web chat (/api/chat) and SSE order status tracking.' },
      { commit: 'e11e46f', text: 'Recorded first Haiku 5.5 and Gemini Flash-Lite eval runs in evals/runs/.' },
    ],
  },
];

export default function ChangelogPage() {
  return (
    <section className="site-wrap site-page">
      <div className="site-page-head">
        <h1 className="big">Changelog</h1>
        <p className="site-lead">
          Milestones from the India AI Open build window, traced to real commits in the repository.
        </p>
        <div className="site-actions">
          <Link className="btn" href="/evals">View stored eval runs</Link>
          <Link className="btn" href="/status">Check live status</Link>
        </div>
      </div>

      <div className="site-stack">
        {RELEASES.map((release) => (
          <article key={release.date} className="site-card site-stack">
            <div className="site-panel-head">
              <h2>{release.title}</h2>
              <span className="soft">{release.date}</span>
            </div>
            <ul className="site-ul">
              {release.items.map((item) => (
                <li key={item.commit + item.text}>
                  <code>{item.commit}</code> — {item.text}
                </li>
              ))}
            </ul>
          </article>
        ))}
      </div>
    </section>
  );
}
