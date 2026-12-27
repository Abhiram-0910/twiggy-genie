import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Changelog',
  description: 'Real releases and recorded commits of Twiggy Genie across the India AI Open build window.',
};

const RELEASES = [
  {
    date: '27 December 2026',
    title: 'A yes counts only for the bill on the screen',
    items: [
      { commit: '420d184', text: 'A typed, tapped or spoken yes orders only the bill that stands on the screen. If another answer has taken it away, the bill comes back first. Sending a message again never answers the second question.' },
      { commit: 'ebeadf9', text: 'A change of the profile is saved at once only when code knows every word of the sentence. A question about the profile or the cart counts only for what it named: if that changed in another tab, Genie asks again.' },
    ],
  },
  {
    date: '26 December 2026',
    title: 'Stricter voice/language guards, status history, and site accuracy',
    items: [
      { commit: 'f09fe89', text: 'Added Claude Code terminal tab on /assistants and /docs/claude-code, reading client status from docs/client-status.md.' },
      { commit: 'fe82706', text: 'Fixed single-row phone header with Escape-closable menu, optical pill centering, Genie figure headroom, natural wishes, and developer-first tool docs.' },
      { commit: 'd576e63', text: 'Aligned privacy, safety, about, how-it-works, terms, and docs claims with server code and open-origin URLs.' },
      { commit: '866778c', text: 'Added reached status timestamps on order views, cart-stored arrival limits, and eta_minutes in get_menu.' },
      { commit: '6806380', text: 'Required full dish, quantity, total, and closing-question transcript match for spoken yes, plus stricter amount, food, and cancellation checks (bd67885, d50f387, 53afd34).' },
      { commit: '6309fdb', text: 'Included status_history timestamps in track_order, place_order, cancel_order, and order streams.' },
    ],
  },
  {
    date: '25 December 2026',
    title: 'Languages, password reset, live voice, and company site',
    items: [
      { commit: '111de06', text: 'Resolved review findings on cancellation selection, unplaced allergens/amounts, and wait-question ordering.' },
      { commit: '3467a9c', text: 'Added full tool-step inspection, monotonic order status updates, and individual key management (GET /api/tokens, DELETE /api/tokens/{id}).' },
      { commit: 'e40cb34', text: 'Added Gmail SMTP password recovery (/forgot, /reset) with keyed rate hashes (sent_mail) and full key/session revocation.' },
      { commit: '7c23123', text: 'Added Hindi and Telugu page dictionaries and user answer-language preference (migration 0005).' },
      { commit: '1ec9f3c', text: 'Shipped Gemini Live real-time voice ordering with ephemeral session tokens and 20-second spoken confirmation checks.' },
      { commit: '6988170', text: 'Deployed production build to Vercel (region sin1) with Neon Postgres and split /order from the company site (a455224, 582d772, 51668f7).' },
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
