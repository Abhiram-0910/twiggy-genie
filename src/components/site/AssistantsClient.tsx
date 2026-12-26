'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useRef, useState, useSyncExternalStore, type FormEvent, type KeyboardEvent } from 'react';
import { createGuestToken } from '@/components/lib/api';
import { ALLERGENS, CITIES, DIETS, type Allergen, type City, type Diet } from '@/contract';
import {
  CHAT_MESSAGES_PER_DAY,
  TEST_TOKEN_LIFETIME_END,
  TEST_TOKEN_WINDOW_MINUTES,
  TEST_TOKENS_PER_WINDOW,
} from '@/contract/policy';
import type { ClientStatusMap } from '@/content/site/client-status';
import { CopyButton } from './CopyButton';

type ClientId = 'claude' | 'claude-code' | 'cursor' | 'vscode' | 'gemini-cli' | 'inspector' | 'other';

const TABS: { id: ClientId; label: string }[] = [
  { id: 'claude', label: 'Claude' },
  { id: 'claude-code', label: 'Claude Code' },
  { id: 'cursor', label: 'Cursor' },
  { id: 'vscode', label: 'VS Code' },
  { id: 'gemini-cli', label: 'Gemini CLI' },
  { id: 'inspector', label: 'MCP Inspector' },
  { id: 'other', label: 'Other clients' },
];

const DIET_LABELS: Record<Diet, string> = {
  veg: 'Vegetarian',
  jain: 'Jain',
  eggetarian: 'Eggetarian',
  nonveg: 'Non-veg',
};

const DOCS_DATE = '26 December 2026';

function isClientId(value: string | null): value is ClientId {
  return TABS.some((t) => t.id === value);
}

function toBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

const noopSubscribe = () => () => {};

type FirstTry = {
  city: string;
  cityDishes: number;
  fittingDishes: number;
  restaurantId: string;
  restaurantName: string;
  dishId: string;
  dishName: string;
  total: number;
  etaMinutes: number;
};

export function AssistantsClient({
  defaultOrigin,
  toolCount,
  firstTry,
  clientStatus,
}: {
  defaultOrigin: string;
  toolCount: number;
  firstTry: FirstTry;
  clientStatus: ClientStatusMap;
}) {
  const searchParams = useSearchParams();
  const origin = useSyncExternalStore(noopSubscribe, () => window.location.origin, () => defaultOrigin);

  const paramClient = searchParams.get('client');
  const [localTab, setLocalTab] = useState<ClientId>('claude');
  const tab: ClientId = isClientId(paramClient) ? paramClient : localTab;

  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const [city, setCity] = useState<City>(CITIES[0]);
  const [diet, setDiet] = useState<Diet>('veg');
  const [allergens, setAllergens] = useState<Allergen[]>(['peanut']);
  const [budgetText, setBudgetText] = useState('500');
  const [budgetNote, setBudgetNote] = useState<string | null>(null);

  const [busy, setBusy] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const mcpUrl = `${origin}/mcp`;

  function selectTab(nextId: ClientId) {
    setLocalTab(nextId);
    const url = new URL(window.location.href);
    url.searchParams.set('client', nextId);
    window.history.replaceState(null, '', url.toString());
  }

  function onTabKey(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let nextIndex: number | null = null;
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % TABS.length;
    else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + TABS.length) % TABS.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = TABS.length - 1;
    if (nextIndex === null) return;
    event.preventDefault();
    selectTab(TABS[nextIndex]!.id);
    tabRefs.current[nextIndex]?.focus();
  }

  function toggleAllergen(item: Allergen) {
    setAllergens((prev) => (prev.includes(item) ? prev.filter((a) => a !== item) : [...prev, item]));
  }

  async function makeToken(event?: FormEvent) {
    event?.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    const parsedBudget = budgetText.trim() ? Number(budgetText.trim()) : null;
    if (parsedBudget !== null && (!Number.isInteger(parsedBudget) || parsedBudget <= 0 || parsedBudget > 100_000)) {
      setBusy(false);
      setError('Budget must be a whole number between 1 and 100,000, or left blank for no profile budget.');
      return;
    }
    const res = await createGuestToken({
      city,
      diet,
      allergens,
      budget: parsedBudget,
    });
    setBusy(false);
    if (!res.ok) {
      setError(res.refusal.message);
      return;
    }
    setToken(res.token);
  }

  // Never put a real token inside the Cursor deep link; it reads TWIGGY_TOKEN from Cursor's process environment.
  const cursorPayload = JSON.stringify({
    url: mcpUrl,
    headers: { Authorization: 'Bearer ${env:TWIGGY_TOKEN}' },
  });
  const cursorInstallUrl = `cursor://anysphere.cursor-deeplink/mcp/install?name=twiggy&config=${encodeURIComponent(toBase64(cursorPayload))}`;

  const cursorJson = JSON.stringify({
    mcpServers: {
      twiggy: {
        url: mcpUrl,
        headers: { Authorization: 'Bearer ${env:TWIGGY_TOKEN}' },
      },
    },
  }, null, 2);

  const vscodeJson = JSON.stringify({
    inputs: [
      {
        type: 'promptString',
        id: 'twiggy-token',
        description: 'Twiggy MCP bearer token',
        password: true,
      },
    ],
    servers: {
      twiggy: {
        type: 'http',
        url: mcpUrl,
        headers: { Authorization: 'Bearer ${input:twiggy-token}' },
      },
    },
  }, null, 2);

  const geminiJson = JSON.stringify({
    mcpServers: {
      twiggy: {
        httpUrl: mcpUrl,
        headers: {
          Authorization: 'Bearer $TWIGGY_TOKEN',
        },
        timeout: 10000,
      },
    },
  }, null, 2);

  // Reads the token without showing it, so that it never stands in the shell history.
  const readToken = 'read -rs TWIGGY_TOKEN && export TWIGGY_TOKEN';
  const claudeCodeCmd = `${readToken}\nclaude mcp add --transport http twiggy "${mcpUrl}" \\\n  --header "Authorization: Bearer $TWIGGY_TOKEN"`;
  const claudeCodeJson = JSON.stringify({
    mcpServers: {
      twiggy: {
        type: 'http',
        url: mcpUrl,
        headers: {
          Authorization: 'Bearer ${TWIGGY_TOKEN}',
        },
      },
    },
  }, null, 2);

  const geminiAddCmd = `${readToken}\ngemini mcp add --scope user --transport http \\\n  --header "Authorization: Bearer $TWIGGY_TOKEN" twiggy "${mcpUrl}"`;
  const inspectorCmd = `${readToken}\nexport TWIGGY_URL="${origin}"\nnpx --yes @modelcontextprotocol/inspector@2.20.0 \\\n  --cli "$TWIGGY_URL/mcp" --transport http \\\n  --method tools/list --header "Authorization: Bearer $TWIGGY_TOKEN"`;

  const expiresFormatted = new Date(TEST_TOKEN_LIFETIME_END).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  });

  const clients = [
    { name: <>MCP Inspector (<code>@modelcontextprotocol/<wbr />inspector@2.20.0</code>)</>, status: clientStatus.inspector, needs: <>Node.js / <code>npx</code>, server URL, bearer token</> },
    { name: <>Twiggy web chat (<code>/order</code>)</>, status: clientStatus['web-chat'], needs: <>Browser only; calls <code>/mcp</code> internally</> },
    { name: <>Claude (Desktop &amp; Web)</>, status: clientStatus.claude, needs: <>Hosted HTTPS <code>/mcp</code> URL, Custom Connector + Bearer key</> },
    { name: <>Claude Code (terminal)</>, status: clientStatus['claude-code'], needs: <><code>claude</code> CLI, <code>TWIGGY_TOKEN</code> env var, <code>/mcp</code> URL</> },
    { name: <>Cursor</>, status: clientStatus.cursor, needs: <>Cursor, <code>TWIGGY_TOKEN</code> env var or <code>.cursor/mcp.json</code></> },
    { name: <>VS Code</>, status: clientStatus.vscode, needs: <>VS Code with MCP support, <code>.vscode/mcp.json</code></> },
    { name: <>Gemini CLI</>, status: clientStatus['gemini-cli'], needs: <>Gemini CLI, <code>~/.gemini/settings.json</code> with <code>httpUrl</code> &amp; <code>headers</code></> },
    { name: <>Gemini app (web &amp; mobile)</>, status: clientStatus['gemini-app'], needs: <>Per <a href="https://support.google.com/gemini/answer/17209137" target="_blank" rel="noreferrer">Google Gemini Apps Help<span className="vh"> (opens in new tab)</span></a> (checked {DOCS_DATE}): 18+ and in the US only, personal Google Account, History on, English</> },
  ];

  return (
    <>
      <section className="site-band" aria-labelledby="server-address">
        <div className="site-wrap site-stack">
          <div className="site-band-head">
            <h2 id="server-address">1. Server address</h2>
            <p className="soft">
              Streamable HTTP endpoint supporting both initialized sessions and stateless tool calls. Send your token in <code>Authorization: Bearer &lt;token&gt;</code>.
            </p>
          </div>
          <div className="code">
            <code>{mcpUrl}</code>
            <CopyButton text={mcpUrl} what="MCP server URL" />
          </div>
        </div>
      </section>

      <section className="site-band" aria-labelledby="token-step">
        <div className="site-wrap site-two">
          <form className="site-stack" onSubmit={(e) => void makeToken(e)} aria-label="Generate guest MCP token">
            <h2 id="token-step">2. Get a token</h2>
            <p className="soft">
              Create a fresh guest profile and bearer token via <code>POST /api/eval/token</code>. Each token is shown once and stored as a SHA-256 hash. Signed-in accounts can create and revoke keys one session at a time on <Link href="/profile">Profile</Link>.
            </p>
            <div className="site-form-grid">
              <div className="site-control">
                <label htmlFor="guest-city">City</label>
                <select id="guest-city" value={city} onChange={(e) => setCity(e.target.value as City)}>
                  {CITIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div className="site-control">
                <label htmlFor="guest-diet">Diet</label>
                <select id="guest-diet" value={diet} onChange={(e) => setDiet(e.target.value as Diet)}>
                  {DIETS.map((d) => <option key={d} value={d}>{DIET_LABELS[d]}</option>)}
                </select>
              </div>
              <div className="site-control">
                <label htmlFor="guest-budget">Budget in ₹ (optional)</label>
                <input
                  id="guest-budget"
                  inputMode="numeric"
                  value={budgetText}
                  onChange={(e) => {
                    const cleaned = e.target.value.replace(/\D/g, '');
                    setBudgetNote(cleaned !== e.target.value ? 'Whole rupees only (leave blank for no profile budget).' : null);
                    setBudgetText(cleaned);
                  }}
                  placeholder="Blank = ₹2,000 cap only"
                />
              </div>
            </div>
            {budgetNote && <p className="soft">{budgetNote}</p>}
            <fieldset className="site-fieldset">
              <legend>Labelled allergens to block</legend>
              <div className="chips wrap">
                {ALLERGENS.map((item) => (
                  <button
                    key={item}
                    type="button"
                    className="chip"
                    aria-pressed={allergens.includes(item)}
                    onClick={() => toggleAllergen(item)}
                  >
                    {item.replace('_', ' ')}
                  </button>
                ))}
              </div>
            </fieldset>
            <div className="site-actions">
              <button
                type="submit"
                className="btn live ready"
                aria-busy={busy || undefined}
                aria-disabled={busy || undefined}
              >
                <span className="lbl">{token ? 'Mint a new guest token' : 'Get a guest token'}</span>
                <i className="spin" aria-hidden="true" />
              </button>
            </div>
            {token && <p className="soft">Minting again creates a separate user and replaces the token shown beside this form.</p>}
            {error && <p className="site-hint" role="alert">{error}</p>}
          </form>

          <div className="site-card">
            <h3>Your token</h3>
            {token ? (
              <div className="site-stack" role="status">
                <p className="soft">Shown once, valid until {expiresFormatted} (never saved in the browser):</p>
                <div className="code">
                  <code>{token}</code>
                  <CopyButton text={token} what="guest bearer token" />
                </div>
                <p className="soft">Copy it now. The commands below ask for it, so it does not end up in your shell history.</p>
              </div>
            ) : (
              <p className="soft">Press &ldquo;Get a guest token&rdquo; to mint a bearer token for these food rules. A new token appears here once.</p>
            )}
          </div>
        </div>
      </section>

      <section className="site-band" aria-labelledby="client-step">
        <div className="site-wrap site-stack">
          <div className="site-band-head">
            <h2 id="client-step">3. Connect your client</h2>
            <p className="soft">
              Setup matches each client&apos;s official docs checked on {DOCS_DATE}. The selected tab stays in the page address (<code>?client=…</code>) so you can link directly to any setup.
            </p>
          </div>

          <div className="site-tabs" role="tablist" aria-label="MCP clients">
            {TABS.map((item, idx) => (
              <button
                key={item.id}
                ref={(el) => { tabRefs.current[idx] = el; }}
                type="button"
                role="tab"
                id={`tab-${item.id}`}
                aria-selected={tab === item.id}
                aria-controls={`panel-${item.id}`}
                tabIndex={tab === item.id ? 0 : -1}
                className="chip"
                onClick={() => selectTab(item.id)}
                onKeyDown={(e) => onTabKey(e, idx)}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div
            id="panel-claude"
            role="tabpanel"
            aria-labelledby="tab-claude"
            hidden={tab !== 'claude'}
            className="site-card"
          >
            <div className="site-panel-head">
              <h3>Claude (Desktop &amp; Web Custom Connectors)</h3>
              <span className={`site-badge ${clientStatus.claude !== 'not tried yet' ? 'site-badge-ok' : ''}`}>{clientStatus.claude}</span>
            </div>
            <p className="soft">
              Source: <a href="https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp" target="_blank" rel="noreferrer">Claude Help — Custom connectors<span className="vh"> (opens in new tab)</span></a> (checked {DOCS_DATE}). Claude connects from Anthropic&apos;s cloud, so use the hosted HTTPS URL rather than <code>127.0.0.1</code>.
            </p>
            <ol className="site-ol">
              <li>Open Claude, go to <b>Customize</b> &rarr; <b>Connectors</b>, and select <b>Add custom connector</b> (Team/Enterprise admins add it in Organization settings first).</li>
              <li>Paste <code>{mcpUrl}</code> as the remote MCP server URL.</li>
              <li>Choose <b>API key</b> (Bearer authentication) and paste your token as <code>Authorization: Bearer</code>.</li>
              <li>In a chat, open <b>+</b> &rarr; <b>Connectors</b>, turn on Twiggy, and send the first test sentence below.</li>
            </ol>
          </div>

          <div
            id="panel-claude-code"
            role="tabpanel"
            aria-labelledby="tab-claude-code"
            hidden={tab !== 'claude-code'}
            className="site-panel-grid"
          >
            <div className="site-card">
              <div className="site-panel-head">
                <h3>Claude Code (terminal)</h3>
                <span className={`site-badge ${clientStatus['claude-code'] !== 'not tried yet' ? 'site-badge-ok' : ''}`}>{clientStatus['claude-code']}</span>
              </div>
              <p className="soft">
                Source: <a href="https://code.claude.com/docs/en/mcp" target="_blank" rel="noreferrer">Claude Code MCP docs<span className="vh"> (opens in new tab)</span></a> (checked {DOCS_DATE}). The first line waits for your token and shows nothing while you paste it, so it stays out of your shell history. Claude Code then saves the token in its own settings, <code>~/.claude.json</code>.
              </p>
              <div className="docs-code">
                <div className="docs-code-head">
                  <span className="soft">Add via terminal</span>
                  <CopyButton text={claudeCodeCmd} label="Copy command" what="Claude Code add command" />
                </div>
                <pre className="site-pre"><code>{claudeCodeCmd}</code></pre>
              </div>
              <p className="soft">
                Run <code>claude mcp list</code> to verify Twiggy connects (add <code>--scope user</code> to share across projects), or read the <Link href="/docs/claude-code">Claude Code docs page</Link>.
              </p>
            </div>
            <div className="site-card">
              <div className="docs-code">
                <div className="docs-code-head">
                  <h3><code>.mcp.json</code> (optional project config)</h3>
                  <CopyButton text={claudeCodeJson} label="Copy config" what="Claude Code .mcp.json" />
                </div>
                <pre className="site-pre"><code>{claudeCodeJson}</code></pre>
              </div>
            </div>
          </div>

          <div
            id="panel-cursor"
            role="tabpanel"
            aria-labelledby="tab-cursor"
            hidden={tab !== 'cursor'}
            className="site-panel-grid"
          >
            <div className="site-card">
              <div className="site-panel-head">
                <h3>Cursor</h3>
                <span className={`site-badge ${clientStatus.cursor !== 'not tried yet' ? 'site-badge-ok' : ''}`}>{clientStatus.cursor}</span>
              </div>
              <p className="soft">
                Source: <a href="https://cursor.com/docs/mcp/install-links" target="_blank" rel="noreferrer">Cursor MCP install links<span className="vh"> (opens in new tab)</span></a> (checked {DOCS_DATE}). Run <code>{readToken}</code>, paste your token, press Enter, and open Cursor from that same shell. The install link holds only the name of the variable, never the token.
              </p>
              <div className="site-actions">
                <a className="btn firm" href={cursorInstallUrl}>Add Twiggy to Cursor</a>
              </div>
              <p className="soft">Open <b>Cursor Settings &rarr; Tools &amp; MCP</b> and confirm all {toolCount} tools appear.</p>
            </div>
            <div className="site-card">
              <div className="docs-code">
                <div className="docs-code-head">
                  <h3><code>.cursor/mcp.json</code></h3>
                  <CopyButton text={cursorJson} label="Copy config" what="Cursor mcp.json" />
                </div>
                <pre className="site-pre"><code>{cursorJson}</code></pre>
              </div>
            </div>
          </div>

          <div
            id="panel-vscode"
            role="tabpanel"
            aria-labelledby="tab-vscode"
            hidden={tab !== 'vscode'}
            className="site-panel-grid"
          >
            <div className="site-card">
              <div className="site-panel-head">
                <h3>VS Code</h3>
                <span className={`site-badge ${clientStatus.vscode !== 'not tried yet' ? 'site-badge-ok' : ''}`}>{clientStatus.vscode}</span>
              </div>
              <p className="soft">
                Source: <a href="https://code.visualstudio.com/docs/copilot/customization/mcp-servers" target="_blank" rel="noreferrer">VS Code MCP Servers<span className="vh"> (opens in new tab)</span></a> (checked {DOCS_DATE}). Uses <code>&quot;type&quot;: &quot;http&quot;</code> and a password prompt input so your token stays out of workspace files.
              </p>
              <ol className="site-ol">
                <li>Save the JSON beside this panel to <code>.vscode/mcp.json</code> (or run <b>MCP: Add Server</b> from the Command Palette).</li>
                <li>When VS Code prompts for <code>twiggy-token</code>, paste your guest or profile token.</li>
              </ol>
            </div>
            <div className="site-card">
              <div className="docs-code">
                <div className="docs-code-head">
                  <h3><code>.vscode/mcp.json</code></h3>
                  <CopyButton text={vscodeJson} label="Copy config" what="VS Code mcp.json" />
                </div>
                <pre className="site-pre"><code>{vscodeJson}</code></pre>
              </div>
            </div>
          </div>

          <div
            id="panel-gemini-cli"
            role="tabpanel"
            aria-labelledby="tab-gemini-cli"
            hidden={tab !== 'gemini-cli'}
            className="site-panel-grid"
          >
            <div className="site-card">
              <div className="site-panel-head">
                <h3>Gemini CLI</h3>
                <span className={`site-badge ${clientStatus['gemini-cli'] !== 'not tried yet' ? 'site-badge-ok' : ''}`}>{clientStatus['gemini-cli']}</span>
              </div>
              <p className="soft">
                Source: <a href="https://geminicli.com/docs/tools/mcp-server.md" target="_blank" rel="noreferrer">Gemini CLI MCP docs<span className="vh"> (opens in new tab)</span></a> (checked {DOCS_DATE}). <code>httpUrl</code> is its field for Streamable HTTP, and it sends custom <code>headers</code>. It starts MCP servers only in a folder that you trust. Keep the server name without underscores (<code>twiggy</code>). The command saves your token in <code>~/.gemini/settings.json</code>; with the JSON beside it, that file holds only the name of the variable.
              </p>
              <div className="docs-code">
                <div className="docs-code-head">
                  <span className="soft">Or add via CLI</span>
                  <CopyButton text={geminiAddCmd} label="Copy command" what="Gemini CLI add command" />
                </div>
                <pre className="site-pre"><code>{geminiAddCmd}</code></pre>
              </div>
            </div>
            <div className="site-card">
              <div className="docs-code">
                <div className="docs-code-head">
                  <h3><code>~/.gemini/settings.json</code></h3>
                  <CopyButton text={geminiJson} label="Copy config" what="Gemini CLI settings.json" />
                </div>
                <pre className="site-pre"><code>{geminiJson}</code></pre>
              </div>
            </div>
          </div>

          <div
            id="panel-inspector"
            role="tabpanel"
            aria-labelledby="tab-inspector"
            hidden={tab !== 'inspector'}
            className="site-panel-grid"
          >
            <div className="site-card">
              <div className="site-panel-head">
                <h3>MCP Inspector</h3>
                <span className={`site-badge ${clientStatus.inspector !== 'not tried yet' ? 'site-badge-ok' : ''}`}>{clientStatus.inspector}</span>
              </div>
              <p className="soft">
                Source: <a href="https://modelcontextprotocol.io/docs/2026-07-28/tools/inspector" target="_blank" rel="noreferrer">MCP Inspector docs<span className="vh"> (opens in new tab)</span></a> (checked {DOCS_DATE}). Tested locally with <code>@modelcontextprotocol/inspector@2.20.0</code> against <code>/mcp</code>: both handshake and stateless calls listed all {toolCount} tools (0 schema errors) and placed a simulated order.
              </p>
              <p className="soft">Omit <code>--cli</code> to open the browser Inspector, pick Streamable HTTP, and add an <code>Authorization: Bearer &lt;token&gt;</code> header.</p>
            </div>
            <div className="site-card">
              <div className="docs-code">
                <div className="docs-code-head">
                  <h3>CLI check</h3>
                  <CopyButton text={inspectorCmd} label="Copy command" what="MCP Inspector command" />
                </div>
                <pre className="site-pre"><code>{inspectorCmd}</code></pre>
              </div>
            </div>
          </div>

          <div
            id="panel-other"
            role="tabpanel"
            aria-labelledby="tab-other"
            hidden={tab !== 'other'}
            className="site-card"
          >
            <h3>Other clients and field differences</h3>
            <p className="soft">
              Each client names the HTTP address field differently and keeps its config in a different place:
            </p>
            <div className="docs-table-wrap">
              <table className="site-table site-table-blocks" role="table">
                <thead role="rowgroup">
                  <tr role="row">
                    <th scope="col" role="columnheader">Client</th>
                    <th scope="col" role="columnheader">Where its config lives</th>
                    <th scope="col" role="columnheader">Address field</th>
                    <th scope="col" role="columnheader">Auth header</th>
                  </tr>
                </thead>
                <tbody role="rowgroup">
                  <tr role="row">
                    <td role="cell">Claude (Desktop / Web)</td>
                    <td role="cell" data-label="Config">Customize &rarr; Connectors UI</td>
                    <td role="cell" data-label="Address field"><code>Remote MCP server URL</code></td>
                    <td role="cell" data-label="Auth">API key (<code>Authorization: Bearer</code>)</td>
                  </tr>
                  <tr role="row">
                    <td role="cell">Claude Code</td>
                    <td role="cell" data-label="Config"><code>claude mcp add</code> or <code>.mcp.json</code></td>
                    <td role="cell" data-label="Address field"><code>url</code> (with <code>&quot;type&quot;: &quot;http&quot;</code>)</td>
                    <td role="cell" data-label="Auth"><code>--header</code> or <code>headers.Authorization</code> (<code>$&#123;TWIGGY_TOKEN&#125;</code>)</td>
                  </tr>
                  <tr role="row">
                    <td role="cell">Cursor</td>
                    <td role="cell" data-label="Config"><code>.cursor/mcp.json</code> or <code>~/.cursor/mcp.json</code></td>
                    <td role="cell" data-label="Address field"><code>url</code></td>
                    <td role="cell" data-label="Auth"><code>headers.Authorization</code></td>
                  </tr>
                  <tr role="row">
                    <td role="cell">VS Code</td>
                    <td role="cell" data-label="Config"><code>.vscode/mcp.json</code></td>
                    <td role="cell" data-label="Address field"><code>url</code> (with <code>&quot;type&quot;: &quot;http&quot;</code>)</td>
                    <td role="cell" data-label="Auth"><code>headers.Authorization</code></td>
                  </tr>
                  <tr role="row">
                    <td role="cell">Gemini CLI</td>
                    <td role="cell" data-label="Config"><code>~/.gemini/settings.json</code> or <code>.gemini/settings.json</code></td>
                    <td role="cell" data-label="Address field"><code>httpUrl</code></td>
                    <td role="cell" data-label="Auth"><code>headers.Authorization</code></td>
                  </tr>
                  <tr role="row">
                    <td role="cell">MCP Inspector</td>
                    <td role="cell" data-label="Config">Browser UI or CLI flags</td>
                    <td role="cell" data-label="Address field"><code>--cli &quot;&lt;url&gt;&quot; --transport http</code></td>
                    <td role="cell" data-label="Auth"><code>--header &quot;Authorization: Bearer …&quot;</code></td>
                  </tr>
                  <tr role="row">
                    <td role="cell">Generic HTTP client</td>
                    <td role="cell" data-label="Config"><code>POST /mcp</code> JSON-RPC 2.0</td>
                    <td role="cell" data-label="Address field">Endpoint URL</td>
                    <td role="cell" data-label="Auth"><code>Authorization: Bearer &lt;token&gt;</code></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div className="site-stack">
            <h3>Client status</h3>
            <div className="docs-table-wrap">
              <table className="site-table site-table-blocks" role="table">
                <thead role="rowgroup">
                  <tr role="row">
                    <th scope="col" role="columnheader">Client</th>
                    <th scope="col" role="columnheader">Connected &amp; tried by us</th>
                    <th scope="col" role="columnheader">Needs</th>
                  </tr>
                </thead>
                <tbody role="rowgroup">
                  {clients.map(({ name, status, needs }, idx) => (
                    <tr key={idx} role="row">
                      <td role="cell">{name}</td>
                      <td role="cell" data-label="Status">{status}</td>
                      <td role="cell" data-label="Needs">{needs}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>

      <section className="site-band" aria-labelledby="first-try">
        <div className="site-wrap site-two">
          <div className="site-stack">
            <h2 id="first-try">4. First sentence to try</h2>
            <p className="soft">
              With a guest token for {firstTry.city}, vegetarian, peanut blocked, and a ₹500 budget, send this right after connecting:
            </p>
            <div className="code">
              <code>Order something spicy under ₹300 that arrives in 30 minutes, no peanuts.</code>
              <CopyButton text="Order something spicy under ₹300 that arrives in 30 minutes, no peanuts." label="Copy prompt" what="first test prompt" />
            </div>
            <p className="soft">
              Or try a direct tool call in MCP Inspector: <code>search_restaurants</code> with <code>&#123;&quot;min_spice&quot;:3,&quot;max_price&quot;:300,&quot;max_eta_minutes&quot;:30&#125;</code>.
            </p>
          </div>
          <div className="site-card">
            <h3>Result to expect</h3>
            <ul className="site-ul">
              <li><code>search_restaurants</code> narrows {firstTry.cityDishes} {firstTry.city} dishes step by step down to {firstTry.fittingDishes} fitting dishes, ranking <code>{firstTry.restaurantName}</code> (<code>{firstTry.restaurantId}</code>) and <code>{firstTry.dishName}</code> (<code>{firstTry.dishId}</code>, ₹{firstTry.total}, {firstTry.etaMinutes} min ETA) first.</li>
              <li><code>add_to_cart</code> adds <code>{firstTry.dishId}</code> (total ₹{firstTry.total}).</li>
              <li><code>preview_order</code> returns the 5-check receipt, notes that the same kitchen cooks with peanut and ETA uses city middle, and issues a 10-minute <code>confirmation_id</code> without ordering yet.</li>
              <li>Only after you reply yes does <code>place_order</code> place the simulated order with status <code>PLACED</code>.</li>
            </ul>
          </div>
        </div>
      </section>

      <section className="site-band" aria-labelledby="troubleshooting">
        <div className="site-wrap site-stack">
          <div className="site-band-head">
            <h2 id="troubleshooting">5. Troubleshooting</h2>
            <p className="soft">Real answers returned by our <code>/mcp</code> and auth routes.</p>
          </div>

          <div className="site-details-list">
            <details className="site-details">
              <summary><span>401 Unauthorized (<code>Unknown, revoked or expired token</code>)</span></summary>
              <div className="site-details-body">
                <p>
                  <code>/mcp</code> returns HTTP <code>401</code> with header <code>WWW-Authenticate: Bearer</code> when the <code>Authorization: Bearer &lt;token&gt;</code> header is missing or does not match an active row in <code>api_token</code>.
                </p>
                <p>
                  Check that your client actually expands environment variables (for example <code>$TWIGGY_TOKEN</code> in Claude Code or Gemini CLI, or <code>$&#123;env:TWIGGY_TOKEN&#125;</code> in Cursor) and includes the <code>Bearer </code> prefix. A refused token never falls back to a guest user.
                </p>
              </div>
            </details>

            <details className="site-details">
              <summary><span>Expired or revoked token</span></summary>
              <div className="site-details-body">
                <p>
                  Guest and account tokens expire on <code>{TEST_TOKEN_LIFETIME_END}</code>, or immediately when you click <b>End this key</b> (<code>DELETE /api/tokens/&#123;id&#125;</code>) or, with two or more active keys, <b>End all keys</b> (<code>DELETE /api/tokens</code>) on <Link href="/profile">Profile</Link>.
                </p>
                <p>
                  Once expired or revoked, <code>findToken()</code> stops matching it and <code>/mcp</code> answers HTTP <code>401</code> (<code>Unknown, revoked or expired token</code>). Mint a fresh guest token above or generate a new key on <Link href="/profile">Profile</Link>.
                </p>
              </div>
            </details>

            <details className="site-details">
              <summary><span>Tools do not show up in the client</span></summary>
              <div className="site-details-body">
                <p>
                  Verify the transport and endpoint: Twiggy uses Streamable HTTP at <code>/mcp</code>, not stdio or SSE. Gemini CLI keeps servers switched off in a folder that you have not trusted; in VS Code, include <code>&quot;type&quot;: &quot;http&quot;</code>; in Claude Web/Desktop, use the hosted HTTPS URL rather than <code>http://127.0.0.1</code>.
                </p>
                <p>
                  Our server starts a fresh <code>McpServer</code> on every request, so both clients that send an <code>initialize</code> handshake and stateless clients get all {toolCount} tools.
                </p>
              </div>
            </details>

            <details className="site-details">
              <summary><span>Wrong field name (<code>INVALID_INPUT</code> or <code>ignored_arguments</code>)</span></summary>
              <div className="site-details-body">
                <p>
                  <code>renameArguments()</code> automatically maps common aliases such as <code>dishId</code> &rarr; <code>dish_id</code>, <code>qty</code> &rarr; <code>quantity</code>, <code>budget</code> &rarr; <code>max_total</code>, <code>eta</code> &rarr; <code>max_eta_minutes</code>, and <code>allergens</code> &rarr; <code>exclude_allergens</code>.
                </p>
                <p>
                  If an unknown field looks like a diet, allergen, or limit (for example <code>gluten_free</code> or <code>max_calories</code>), the server refuses the call with <code>INVALID_INPUT</code> (<code>&ldquo;This tool has no argument &hellip;, so nothing was done.&rdquo;</code>) so a safety rule is never silently dropped. Harmless extra fields run normally and are listed under <code>ignored_arguments</code>.
                </p>
              </div>
            </details>

            <details className="site-details">
              <summary><span>Too many requests (<code>429 RATE_LIMITED</code> or <code>DAILY_LIMIT</code>)</span></summary>
              <div className="site-details-body">
                <p>
                  <code>POST /api/eval/token</code> limits each IP address to {TEST_TOKENS_PER_WINDOW} guest tokens per {TEST_TOKEN_WINDOW_MINUTES} minutes, returning HTTP <code>429</code> with <code>RATE_LIMITED</code> (<code>&ldquo;At most {TEST_TOKENS_PER_WINDOW} test tokens in {TEST_TOKEN_WINDOW_MINUTES} minutes. Try again later.&rdquo;</code>).
                </p>
                <p>
                  Reuse one bearer token across a whole session instead of minting per tool call. Web chat (<code>POST /api/chat</code>) is separately capped at {CHAT_MESSAGES_PER_DAY} messages per user per 24 hours (<code>DAILY_LIMIT</code>), while direct <code>/mcp</code> tool calls have no per-minute cap.
                </p>
              </div>
            </details>
          </div>

          <div className="site-actions">
            <Link className="btn firm" href="/docs/tools">Browse the {toolCount} tool contracts</Link>
            <Link className="btn" href="/docs/errors">All refusal &amp; error codes</Link>
            <Link className="btn" href="/docs/questions-and-problems">Questions &amp; problems</Link>
          </div>
        </div>
      </section>
    </>
  );
}
