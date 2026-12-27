import fs from 'node:fs';
import path from 'node:path';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { describe, expect, it } from 'vitest';
import { POST as mcpPost } from '@/app/mcp/route';
import { GET as llmsGet } from '@/app/(web)/(site)/llms.txt/route';
import { GET as rawDocGet } from '@/app/(web)/(site)/raw/docs/[...slug]/route';
import { GET as robotsGet } from '@/app/(web)/(site)/robots.txt/route';
import sitemap from '@/app/(web)/(site)/sitemap';
import { CHAT_ERROR_CODES, publishedTools, REFUSAL_CODES, TOOLS, type ToolName } from '@/contract';
import {
  ASK_AGAIN_ABOVE,
  CHAT_MESSAGES_PER_DAY,
  CONFIRMATION_MINUTES,
  DEFAULT_SEARCH_RESTAURANTS,
  DISHES_PER_RESTAURANT,
  GROUP_HOURS,
  MAX_FRIENDS,
  MAX_PROFILE_BUDGET,
  MAX_QUANTITY,
  MAX_SEARCH_RESTAURANTS,
  MILD_MAXIMUM,
  ORDER_HISTORY_LIMIT,
  SPICY_MINIMUM,
  TEST_TOKENS_PER_WINDOW,
} from '@/contract/policy';
import { getDocs } from '@/content/site/docs';
import { parseClientStatuses, readClientStatuses } from '@/content/site/client-status';
import { docToMarkdown, parseMarkdownDoc } from '@/content/site/docs-markdown';
import { loadEvalRuns } from '@/content/site/evals';
import { getHomeData } from '@/content/site/home';
import { readInstalledLicences } from '@/content/site/licences';
import { TOOL_EXAMPLES } from '@/content/site/tool-examples';
import { catalog } from '@/server/catalog';
import { createTestUser } from '@/server/tokens';

const MCP_URL = new URL('http://localhost/mcp');

describe('site content vs live sources', () => {
  it('home data matches the contest dataset and policy constants', () => {
    const home = getHomeData();
    expect(home.counts.restaurants).toBe(catalog.restaurants.length);
    expect(home.counts.dishes).toBe(catalog.dishes.length);
    expect(home.counts.tools).toBe(Object.keys(TOOLS).length);
    expect(home.counts.maxFriends).toBe(MAX_FRIENDS);
    expect(home.counts.groupHours).toBe(GROUP_HOURS);
    expect(home.counts.askAgainAbove).toBe(ASK_AGAIN_ABOVE);
    expect(home.counts.confirmationMinutes).toBe(CONFIRMATION_MINUTES);

    expect(home.search.counts.map((c) => c.dishes_left)).toEqual([500, 450, 358, 291, 291, 98, 60, 5]);
    expect(home.receipt.restaurant.name).toBe('Sweet Corner 85');
    expect(home.receipt.items[0]!.name).toBe('Mysore Masala Dosa (Regular)');
    expect(home.receipt.total).toBe(272);
    expect(home.receipt.delivery.eta_minutes).toBe(19);
    expect(home.receipt.checks).toHaveLength(5);
    expect(home.receipt.checks.every((c) => c.passed)).toBe(true);
    expect(home.languages).toHaveLength(4);
  });

  it('tool doc pages match live MCP tools/list and required doc sections', async () => {
    const made = await createTestUser({ city: 'Bengaluru', diet: 'veg', allergens: [], budget: 500, address: null }, '127.0.0.1');
    if (!made.ok) throw new Error(made.refusal.message);

    const client = new Client({ name: 'site-test', version: '1' });
    await client.connect(new StreamableHTTPClientTransport(MCP_URL, {
      fetch: async (url, init) => {
        const req = new Request(url, init);
        return req.method === 'POST' ? mcpPost(req) : new Response(null, { status: 405 });
      },
      requestInit: { headers: { authorization: `Bearer ${made.token}` } },
    }));
    const { tools: liveTools } = await client.listTools();

    const docPages = getDocs();
    const toolDocPages = docPages.filter((d) => d.slug.startsWith('tools/'));
    const contractTools = publishedTools();

    expect(toolDocPages.map((d) => d.title).sort()).toEqual(liveTools.map((t) => t.name).sort());
    expect(contractTools.map((t) => t.name).sort()).toEqual(liveTools.map((t) => t.name).sort());

    for (const live of liveTools) {
      const doc = toolDocPages.find((d) => d.title === live.name)!;
      const contract = contractTools.find((t) => t.name === live.name)!;
      expect(doc.description).not.toBe(live.description);
      expect(doc.description.length).toBeGreaterThan(20);

      const sectionIds = doc.sections.map((s) => s.id);
      expect(sectionIds).toEqual(['what-and-when', 'sentences', 'input', 'output', 'example', 'errors', 'changes']);

      const whatSection = doc.sections.find((s) => s.id === 'what-and-when')!;
      const quoteBlock = whatSection.blocks.find((b) => b.type === 'quote') as { label: string; text: string } | undefined;
      expect(quoteBlock?.label).toBe('What the assistant reads');
      expect(quoteBlock?.text).toBe(live.description);
      expect(quoteBlock?.text).toBe(contract.description);
      const whatText = JSON.stringify(whatSection);
      expect(whatText).toContain(`readOnlyHint: ${Boolean(live.annotations?.readOnlyHint)}`);
      expect(whatText).toContain(`destructiveHint: ${Boolean(live.annotations?.destructiveHint)}`);
      expect(whatText).toContain(`idempotentHint: ${Boolean(live.annotations?.idempotentHint)}`);
      expect(whatText).toContain(`openWorldHint: ${Boolean(live.annotations?.openWorldHint)}`);

      const inputSection = doc.sections.find((s) => s.id === 'input')!;
      const liveInputProps = Object.keys((live.inputSchema as { properties?: object }).properties ?? {});
      if (liveInputProps.length === 0) {
        expect(inputSection.blocks[0]!.type).toBe('p');
      } else {
        const table = inputSection.blocks.find((b) => b.type === 'table') as { headers: string[]; rows: string[][] };
        expect(table.headers).toEqual(['Name', 'Type', 'Required', 'Limits', 'Default']);
        expect(table.rows.map((r) => r[0])).toEqual(liveInputProps);
      }

      const outputSection = doc.sections.find((s) => s.id === 'output')!;
      const liveOutputProps = Object.keys((live.outputSchema as { properties?: object }).properties ?? {});
      const outTable = outputSection.blocks.find((b) => b.type === 'table') as { rows: string[][] };
      const topOutputNames = outTable.rows.map((r) => r[0]!).filter((name) => !name.includes('.'));
      expect(topOutputNames).toEqual(liveOutputProps);

      if (live.name === 'search_restaurants') {
        expect(liveInputProps).toContain('sort');
      }
      if (live.name === 'get_menu') {
        expect(outTable.rows.map((r) => r[0])).toContain('dishes[].eta_minutes');
      }
      if (live.name === 'place_order' || live.name === 'track_order' || live.name === 'cancel_order') {
        expect(topOutputNames).toContain('status_history');
        expect(outTable.rows.map((r) => r[0])).toContain('status_history[].reached_at');
      }
    }
  });

  it('every tool example matches the tool Zod input and output schema', () => {
    for (const name of Object.keys(TOOLS) as ToolName[]) {
      const example = TOOL_EXAMPLES[name];
      expect(TOOLS[name].input.safeParse(example.input).success, `${name} input`).toBe(true);
      expect(TOOLS[name].output.safeParse(example.output).success, `${name} output`).toBe(true);
    }
  });

  it('errors and limits docs match all refusal codes, chat error codes, and policy constants', () => {
    const docs = getDocs();
    const errorsDoc = docs.find((d) => d.slug === 'errors')!;
    const refusalTable = errorsDoc.sections.find((s) => s.id === 'refusal-codes')!.blocks[0] as { rows: string[][] };
    expect(refusalTable.rows.map((r) => r[0])).toEqual([...REFUSAL_CODES]);

    const chatTable = errorsDoc.sections.find((s) => s.id === 'chat-errors')!.blocks[0] as { rows: string[][] };
    expect(chatTable.rows.map((r) => r[0])).toEqual([...CHAT_ERROR_CODES]);

    const limitsDoc = docs.find((d) => d.slug === 'limits')!;
    const limitsText = JSON.stringify(limitsDoc);
    for (const value of [
      MAX_QUANTITY,
      MAX_PROFILE_BUDGET.toLocaleString('en-IN'),
      ASK_AGAIN_ABOVE.toLocaleString('en-IN'),
      CONFIRMATION_MINUTES,
      GROUP_HOURS,
      MAX_FRIENDS,
      CHAT_MESSAGES_PER_DAY,
      DEFAULT_SEARCH_RESTAURANTS,
      MAX_SEARCH_RESTAURANTS,
      DISHES_PER_RESTAURANT,
      SPICY_MINIMUM,
      MILD_MAXIMUM,
      ORDER_HISTORY_LIMIT,
      TEST_TOKENS_PER_WINDOW,
    ]) {
      expect(limitsText).toContain(String(value));
    }
  });

  it('markdown route and copy serializer match every doc page and llms.txt lists them', async () => {
    const docs = getDocs('http://localhost');
    const llms = await llmsGet().text();

    for (const doc of docs) {
      const expectedMd = docToMarkdown(doc);
      const parts = doc.slug.split('/');
      parts[parts.length - 1] = `${parts[parts.length - 1]}.md`;
      const res = await rawDocGet(new Request(`http://localhost/raw/docs/${parts.join('/')}`), {
        params: Promise.resolve({ slug: parts }),
      });
      expect(res.status, doc.slug).toBe(200);
      expect(res.headers.get('content-type')).toContain('text/markdown');
      expect(await res.text()).toBe(expectedMd);
      expect(llms).toContain(`/raw/docs/${doc.slug}.md`);
      expect(expectedMd).toContain(`# ${doc.title}`);
      for (const s of doc.sections) {
        expect(expectedMd).toContain(`## ${s.heading}`);
      }
    }

    const tokenRes = await rawDocGet(new Request('http://127.0.0.1:3003/raw/docs/get-a-token.md', {
      headers: { host: '127.0.0.1:3003' },
    }), {
      params: Promise.resolve({ slug: ['get-a-token.md'] }),
    });
    expect(await tokenRes.text()).toContain('http://127.0.0.1:3003/api/eval/token');
  });

  it('markdown parser turns docs/voice.md format into a complete DocPage', () => {
    const sampleVoice = [
      '# The voice of Genie',
      '',
      'A visitor presses one button and talks.',
      '',
      '## How a spoken message travels',
      '',
      '1. The page asks `POST /api/voice/session` for a key.',
      '2. Audio goes to Google.',
      '',
      '| Text | What it is |',
      '|---|---|',
      '| `message` | Clean wish |',
      '| `heard` | Full transcript |',
    ].join('\n');
    const parsed = parseMarkdownDoc(sampleVoice, {
      slug: 'voice',
      href: '/docs/voice',
      group: 'Rules and flow',
      fallbackTitle: 'Voice',
      fallbackDescription: 'Voice docs',
    });
    expect(parsed.title).toBe('The voice of Genie');
    expect(parsed.description).toBe('A visitor presses one button and talks.');
    expect(parsed.sections).toHaveLength(1);
    expect(parsed.sections[0]!.blocks.map((b) => b.type)).toEqual(['ol', 'table']);

    const voiceFileExists = fs.existsSync(path.join(process.cwd(), 'docs', 'voice.md'));
    const hasVoiceDoc = getDocs().some((d) => d.slug === 'voice');
    expect(hasVoiceDoc).toBe(voiceFileExists);
  });

  it('installed licences match package.json dependencies and devDependencies, and LICENSE file exists', () => {
    const licenseText = fs.readFileSync(path.join(process.cwd(), 'LICENSE'), 'utf8');
    expect(licenseText).toContain('Copyright (c) 2026 Abhiram. All rights reserved.');
    expect(licenseText).toContain('evaluation');

    const pkg = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'package.json'), 'utf8')) as {
      dependencies: Record<string, string>;
      devDependencies: Record<string, string>;
    };
    const { packages, fonts } = readInstalledLicences();
    const expectedCount = Object.keys(pkg.dependencies).length + Object.keys(pkg.devDependencies).length;
    expect(packages).toHaveLength(expectedCount);
    expect(packages.every((p) => p.license && p.license !== 'not installed locally')).toBe(true);
    expect(fonts.map((f) => f.family)).toEqual(['Archivo', 'Noto Sans Devanagari', 'Noto Sans Telugu']);
  });

  it('eval runs loader matches every report.json on disk', () => {
    const runsDir = path.join(process.cwd(), 'evals', 'runs');
    const folders = fs.readdirSync(runsDir).filter((f) => fs.existsSync(path.join(runsDir, f, 'report.json')));
    const loaded = loadEvalRuns();
    expect(loaded).toHaveLength(folders.length);
    for (const run of loaded) {
      const raw = JSON.parse(fs.readFileSync(path.join(runsDir, run.folder, 'report.json'), 'utf8')) as {
        model: string;
        commit: string;
        results: Array<{ success: boolean }>;
      };
      expect(run.model).toBe(raw.model);
      expect(run.commit).toBe(raw.commit);
      expect(run.failed).toHaveLength(raw.results.filter((r) => !r.success).length);
    }
  });

  it('client status defaults to not tried yet when docs/client-status.md is absent', () => {
    const empty = parseClientStatuses(null);
    expect(Object.values(empty).every((v) => v === 'not tried yet')).toBe(true);

    const sample = [
      '| Client | Tried by us |',
      '| --- | --- |',
      '| Claude Code | Yes (26 Dec 2026) |',
      '| MCP Inspector | Yes (25 Dec 2026) |',
    ].join('\n');
    const parsed = parseClientStatuses(sample);
    expect(parsed['claude-code']).toBe('Yes (26 Dec 2026)');
    expect(parsed.inspector).toBe('Yes (25 Dec 2026)');
    expect(parsed.cursor).toBe('not tried yet');
    expect(parseClientStatuses('| Claude (claude.ai) | a |\n| ChatGPT (web) | b |\n| Claude Code | tried, 27 Dec |')).toMatchObject({ claude: 'a', chatgpt: 'b', 'claude-code': 'tried, 27 Dec', 'web-chat': 'not tried yet' });

    const hasFile = fs.existsSync(path.join(process.cwd(), 'docs', 'client-status.md'));
    if (!hasFile) {
      expect(Object.values(readClientStatuses()).every((v) => v === 'not tried yet')).toBe(true);
    }
  });

  it('no command on the site puts a pasted token into the shell history', () => {
    const pages = [
      ...getDocs().flatMap((doc) => doc.sections.flatMap((s) => s.blocks.flatMap((b) => (b.type === 'code' ? [b.code] : [])))),
      fs.readFileSync('src/components/site/AssistantsClient.tsx', 'utf8'),
    ];
    for (const text of pages) expect(text).not.toMatch(/export TWIGGY_TOKEN=|Bearer <your|<your-token>/);
  });

  it('sitemap, robots, and llms.txt cover all site routes and tools', async () => {
    const map = sitemap();
    const urls = map.map((item) => new URL(item.url).pathname);
    for (const required of [
      '/', '/how-it-works', '/safety', '/safety/try', '/problems', '/assistants', '/docs', '/docs/claude-code', '/docs/limits',
      '/docs/questions-and-problems', '/evals', '/status', '/changelog',
      '/about', '/privacy', '/terms', '/licence',
    ]) {
      expect(urls).toContain(required);
    }
    for (const name of Object.keys(TOOLS)) {
      expect(urls).toContain(`/docs/tools/${name}`);
    }
    const rob = await robotsGet().text();
    expect(rob).toContain('Sitemap: https://twiggy-genie-abhiram.vercel.app/sitemap.xml');

    const llms = await llmsGet().text();
    for (const name of Object.keys(TOOLS)) {
      expect(llms).toContain(name);
    }
  });

  it('contains no banned AI-slop words or leaked secret tokens in site source files', () => {
    const banned = /\b(delve|leverage|harness|foster|utilize|facilitate|streamline|bolster|showcase|embark|elevate|unleash|unlock|tapestry|paradigm|synergy|testament|beacon|pivotal|crucial|seamless|seamlessly|cutting-edge|transformative|game-changing|groundbreaking|unparalleled|myriad|plethora|furthermore|moreover)\b/i;
    const dirs = ['src/app/(web)/(site)', 'src/components/site', 'src/content/site'];
    for (const dir of dirs) {
      for (const entry of fs.readdirSync(dir, { recursive: true, withFileTypes: true })) {
        if (!entry.isFile() || !/\.(ts|tsx)$/.test(entry.name)) continue;
        const full = path.join(entry.parentPath, entry.name);
        const content = fs.readFileSync(full, 'utf8');
        expect(content, `slop check in ${full}`).not.toMatch(banned);
        expect(content, `real token leak check in ${full}`).not.toMatch(/twg_[A-Za-z0-9_-]{12,}/);
      }
    }
  });
});
