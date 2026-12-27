import { ALLERGENS, CITIES, publishedTools } from '@/contract';
import { ASK_AGAIN_ABOVE, CONFIRMATION_MINUTES, GROUP_HOURS, MAX_FRIENDS } from '@/contract/policy';
import { getDocs } from '@/content/site/docs';

export const dynamic = 'force-static';

export function GET() {
  const tools = publishedTools();
  const docs = getDocs();
  const lines = [
    '# Twiggy Genie',
    '',
    '> Order food from web chat or any MCP assistant with diet, allergen, budget, ETA, and confirmation-id checks enforced in TypeScript code.',
    '',
    'Built by Abhiram for India AI Open. Uses the contest dataset (120 restaurants, 3,000 dishes across 6 cities). Demo only: no real food is delivered and no money is taken.',
    '',
    '## Key pages',
    '- /: Home page with request box, live dataset 5-check receipt, MCP overview, group orders, and voice/language examples',
    '- /order: Web ordering workspace with Genie streaming chat, live cart, and 5-check bill',
    '- /assistants: Server address, guest token generator (POST /api/eval/token), and setup for Claude Code, Cursor, VS Code, Gemini CLI, and MCP Inspector',
    '- /how-it-works: Wish-to-order pipeline, confirmation fingerprint lock, and simulated status stages',
    '- /ranking: Exact deterministic sort keys (rating, ETA, price, dish id) used in search',
    '- /safety: Diet/allergen rules, unlabelled allergy handling, prompt-injection stripping, and known limits',
    '- /safety/try: Interactive browser attacks against POST /api/eval/token and /mcp with real refusal codes and order counts',
    '- /problems: Documented food delivery problems with sources, what Twiggy enforces in code, and what it cannot solve',
    '- /evals: Raw evaluation reports across sample intents and multi-turn conversations',
    '- /status: Live web, database, and MCP checks (no historical uptime)',
    '- /changelog, /about, /privacy, /terms, /licence',
    '',
    '## Rules summary',
    `- Cities: ${CITIES.join(', ')}`,
    '- Diets, from strictest to loosest (the strictest one named wins): jain (vegetarian dishes marked Jain-friendly), veg (vegetarian dishes), eggetarian (vegetarian and egg), nonveg (every dish)',
    `- Labelled allergens: ${ALLERGENS.join(', ')} (unlabelled foods are flagged, never called safe)`,
    `- Second confirmation above profile budget or ₹${ASK_AGAIN_ABOVE.toLocaleString('en-IN')}; confirmation_id valid ${CONFIRMATION_MINUTES} min`,
    `- Group orders: up to ${MAX_FRIENDS} friends via /group#<token> for ${GROUP_HOURS} hours`,
    '',
    '## MCP endpoint',
    '- Endpoint: POST /mcp (Streamable HTTP, Authorization: Bearer <token>)',
    '- Mint guest token: POST /api/eval/token with {"diet","allergens","city","budget"}',
    '',
    '## MCP tools',
    ...tools.map((t) => `- ${t.name} (/docs/tools/${t.name} · /raw/docs/tools/${t.name}.md): ${t.description}`),
    '',
    '## Docs (HTML and Markdown)',
    ...docs.map((d) => `- ${d.title} (${d.href} · /raw/docs/${d.slug}.md): ${d.description}`),
    '',
  ];
  return new Response(lines.join('\n'), {
    headers: { 'content-type': 'text/markdown; charset=utf-8' },
  });
}
