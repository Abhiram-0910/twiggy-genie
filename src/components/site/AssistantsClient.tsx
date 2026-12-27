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

type ClientId = 'claude-code' | 'cursor' | 'vscode' | 'gemini-cli' | 'inspector' | 'other';
type WebAppId = 'claude' | 'chatgpt';

const WEB_APP_TABS: { id: WebAppId; label: string }[] = [
  { id: 'claude', label: 'Claude' },
  { id: 'chatgpt', label: 'ChatGPT' },
];

const TABS: { id: ClientId; label: string }[] = [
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

const DOCS_DATE = '27 December 2026';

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
  const [localTab, setLocalTab] = useState<ClientId>('claude-code');
  const [webAppTab, setWebAppTab] = useState<WebAppId>('claude');
  const hasKeyClientParam = isClientId(paramClient);
  const tab: ClientId = hasKeyClientParam ? paramClient : localTab;

  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const webAppTabRefs = useRef<Array<HTMLButtonElement | null>>([]);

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

  function onWebAppTabKey(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let nextIndex: number | null = null;
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % WEB_APP_TABS.length;
    else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + WEB_APP_TABS.length) % WEB_APP_TABS.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = WEB_APP_TABS.length - 1;
    if (nextIndex === null) return;
    event.preventDefault();
    setWebAppTab(WEB_APP_TABS[nextIndex]!.id);
    webAppTabRefs.current[nextIndex]?.focus();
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
  const claudeCodeOAuthCmd = `claude mcp add --transport http twiggy "${mcpUrl}"`;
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
    { name: <>MCP Inspector (<code>@modelcontextprotocol/<wbr />inspector@2.20.0</code>)</>, status: clientStatus.inspector, needs: <>Node.js / <code>npx</code> CLI or browser proxy mode, server URL, OAuth sign-in or bearer key</> },
    { name: <>Twiggy web chat (<code>/order</code>)</>, status: clientStatus['web-chat'], needs: <>Browser only; calls <code>/mcp</code> internally</> },
    { name: <>ChatGPT (web)</>, status: clientStatus.chatgpt, needs: <>Hosted HTTPS <code>/mcp</code> URL, Plugins &rarr; plus button &rarr; Add custom MCP server, OAuth sign-in</> },
    { name: <>Claude (claude.ai)</>, status: clientStatus.claude, needs: <>Hosted HTTPS <code>/mcp</code> URL, Customize &rarr; Connectors &rarr; Add custom connector, OAuth sign-in</> },
    { name: <>Claude Code (terminal)</>, status: clientStatus['claude-code'], needs: <><code>claude</code> CLI, <code>/mcp</code> OAuth sign-in or <code>TWIGGY_TOKEN</code> key</> },
    { name: <>Cursor</>, status: clientStatus.cursor, needs: <>Cursor with a bearer key (<code>TWIGGY_TOKEN</code>); <code>cursor://</code> OAuth redirects are refused</> },
    { name: <>VS Code</>, status: clientStatus.vscode, needs: <>VS Code with MCP support, OAuth sign-in or <code>.vscode/mcp.json</code> bearer key</> },
    { name: <>Gemini CLI</>, status: clientStatus['gemini-cli'], needs: <>Gemini CLI, <code>~/.gemini/settings.json</code> with <code>httpUrl</code> &amp; <code>Authorization: Bearer $TWIGGY_TOKEN</code></> },
    { name: <>Gemini app (web &amp; mobile)</>, status: clientStatus['gemini-app'], needs: <>In India the way is Gemini CLI with a key. The Gemini app takes own servers officially only in the US (Source: <a href="https://support.google.com/gemini/answer/17209137" target="_blank" rel="noreferrer">Google Gemini Apps Help<span className="vh"> (opens in new tab)</span></a>, checked {DOCS_DATE}: 18+, US only, personal Google Account, History on, English)</> },
  ];

  return (
    <>
      <section className="site-band" aria-labelledby="server-address">
        <div className="site-wrap site-stack">
          <div className="site-band-head">
            <h2 id="server-address">1. Server address</h2>
            <p className="soft">
              Streamable HTTP endpoint at <code>/mcp</code>. Clients that support sign-in need only this address: the browser opens, you log in to Twiggy and press <b>Allow</b>, and <Link href="/profile">Profile</Link> lists the connection with a <b>Disconnect</b> button. Bearer keys remain the second way below for clients that cannot sign in.
            </p>
          </div>
          <div className="code">
            <code>{mcpUrl}</code>
            <CopyButton text={mcpUrl} what="MCP server URL" />
          </div>
        </div>
      </section>

      <section className="site-band" aria-labelledby="claude-connect">
        <div className="site-wrap site-two">
          <div className="site-card site-stack">
            <div className="site-panel-head">
              <h2 id="claude-connect">2. Connect in under a minute</h2>
              <span className={`site-badge ${clientStatus[webAppTab] !== 'not tried yet' ? 'site-badge-ok' : ''}`}>
                {clientStatus[webAppTab]}
              </span>
            </div>

            <div className="site-tabs" role="tablist" aria-label="Browser assistants">
              {WEB_APP_TABS.map((item, idx) => (
                <button
                  key={item.id}
                  ref={(el) => { webAppTabRefs.current[idx] = el; }}
                  type="button"
                  role="tab"
                  id={`web-tab-${item.id}`}
                  aria-selected={webAppTab === item.id}
                  aria-controls={`web-panel-${item.id}`}
                  tabIndex={webAppTab === item.id ? 0 : -1}
                  className="chip"
                  onClick={() => setWebAppTab(item.id)}
                  onKeyDown={(e) => onWebAppTabKey(e, idx)}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div
              id="web-panel-claude"
              role="tabpanel"
              aria-labelledby="web-tab-claude"
              hidden={webAppTab !== 'claude'}
              className="site-stack"
            >
              <p className="soft">
                Every Claude plan can add a custom connector; the free plan has room for one custom connector. Source: <a href="https://claude.com/docs/connectors/custom" target="_blank" rel="noreferrer">Claude custom connectors docs<span className="vh"> (opens in new tab)</span></a> (checked {DOCS_DATE}). Use the hosted HTTPS address rather than <code>127.0.0.1</code>.
              </p>
              <ol className="site-ol">
                <li>Open Claude and go to <b>Customize</b> &rarr; <b>Connectors</b>.</li>
                <li>Select <b>Add custom connector</b>.</li>
                <li>Paste <code>{mcpUrl}</code> and click <b>Add</b>.</li>
                <li>Click <b>Connect</b>, log in to your Twiggy account, and choose <b>Allow</b>. Manage or end it on <Link href="/profile">Profile</Link>.</li>
              </ol>
            </div>

            <div
              id="web-panel-chatgpt"
              role="tabpanel"
              aria-labelledby="web-tab-chatgpt"
              hidden={webAppTab !== 'chatgpt'}
              className="site-stack"
            >
              <p className="soft">
                Availability depends on your ChatGPT plan (OpenAI&apos;s own pages disagree on which plans include it, so we do not list plan names here). Use the hosted HTTPS <code>/mcp</code> address.
              </p>
              <ol className="site-ol">
                <li>Open <b>ChatGPT on the web</b> and go to <b>Plugins</b>.</li>
                <li>Click the <b>plus button</b> and select <b>Add custom MCP server</b>.</li>
                <li>Paste <code>{mcpUrl}</code> and pick <b>OAuth</b>.</li>
                <li><b>Log in to Twiggy</b> in the popup and press <b>Allow</b>. <Link href="/profile">Profile</Link> lists the connection with <b>Disconnect</b>.</li>
              </ol>
            </div>
          </div>

          <div className="site-card site-stack">
            <h3>3. First sentence to say</h3>
            <p className="soft">
              Once connected, start a chat and send this message:
            </p>
            <div className="code">
              <code>Order something spicy under ₹300 that arrives in 30 minutes, no peanuts.</code>
              <CopyButton text="Order something spicy under ₹300 that arrives in 30 minutes, no peanuts." label="Copy prompt" what="first test prompt" />
            </div>
            <ul className="site-ul">
              <li><code>search_restaurants</code> narrows {firstTry.cityDishes} {firstTry.city} dishes down to {firstTry.fittingDishes} fitting dishes, ranking <code>{firstTry.restaurantName}</code> (<code>{firstTry.restaurantId}</code>) and <code>{firstTry.dishName}</code> (<code>{firstTry.dishId}</code>, ₹{firstTry.total}, {firstTry.etaMinutes} min ETA) first.</li>
              <li><code>add_to_cart</code> puts <code>{firstTry.dishId}</code> in your cart, and <code>preview_order</code> returns the 5-check receipt with a 10-minute <code>confirmation_id</code>.</li>
              <li>Only after you say yes does <code>place_order</code> place the simulated order.</li>
            </ul>
          </div>
        </div>
      </section>

      <section className="site-band" aria-labelledby="more-setup">
        <div className="site-wrap site-stack">
          <h2 id="more-setup">More setups and help</h2>

          <div className="site-details-list">
            <details className="site-details" open={hasKeyClientParam}>
              <summary><span>Programs that take a key</span></summary>
              <div className="site-details-body">
                <div className="site-fold-stack">
                  <div className="site-two">
                    <form className="site-stack" onSubmit={(e) => void makeToken(e)} aria-label="Generate guest MCP token">
                      <h3>Get a guest token</h3>
                      <p className="soft">
                        Create a fresh guest profile and bearer token via <code>POST /api/eval/token</code>. Each token is shown once and stored as a SHA-256 hash. Signed-in accounts can also create and revoke keys on <Link href="/profile">Profile</Link>.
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
                          <p className="soft">Copy it now. The commands below read it silently so it stays out of your shell history.</p>
                        </div>
                      ) : (
                        <p className="soft">Press &ldquo;Get a guest token&rdquo; to mint a bearer token for these food rules. A new token appears here once.</p>
                      )}
                    </div>
                  </div>

                  <div className="site-stack">
                    <h3>Commands and configuration</h3>
                    <div className="site-tabs" role="tablist" aria-label="Key-based MCP clients">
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
                      id="panel-claude-code"
                      role="tabpanel"
                      aria-labelledby="tab-claude-code"
                      hidden={tab !== 'claude-code'}
                      className="site-panel-grid"
                    >
                      <div className="site-card">
                        <div className="site-panel-head">
                          <h4>Claude Code (terminal)</h4>
                          <span className={`site-badge ${clientStatus['claude-code'] !== 'not tried yet' ? 'site-badge-ok' : ''}`}>{clientStatus['claude-code']}</span>
                        </div>
                        <p className="soft">
                          Source: <a href="https://code.claude.com/docs/en/mcp" target="_blank" rel="noreferrer">Claude Code MCP docs<span className="vh"> (opens in new tab)</span></a> (checked {DOCS_DATE}). Register with the URL alone and run <code>/mcp</code> inside <code>claude</code> to log in and press Allow (no key needed), or pass a bearer token with the second option.
                        </p>
                        <div className="docs-code">
                          <div className="docs-code-head">
                            <span className="soft">Sign in via browser (/mcp inside claude)</span>
                            <CopyButton text={claudeCodeOAuthCmd} label="Copy sign-in" what="Claude Code OAuth add command" />
                          </div>
                          <pre className="site-pre" tabIndex={0}><code>{claudeCodeOAuthCmd}</code></pre>
                        </div>
                        <div className="docs-code">
                          <div className="docs-code-head">
                            <span className="soft">Or add with a key (hidden from shell history)</span>
                            <CopyButton text={claudeCodeCmd} label="Copy command" what="Claude Code add command" />
                          </div>
                          <pre className="site-pre" tabIndex={0}><code>{claudeCodeCmd}</code></pre>
                        </div>
                        <p className="soft">
                          Run <code>claude mcp list</code> to verify Twiggy connects, or read the <Link href="/docs/claude-code">Claude Code docs page</Link>. Manage browser sign-ins on <Link href="/profile">Profile</Link>.
                        </p>
                      </div>
                      <div className="site-card">
                        <div className="docs-code">
                          <div className="docs-code-head">
                            <h4><code>.mcp.json</code> (optional project config)</h4>
                            <CopyButton text={claudeCodeJson} label="Copy config" what="Claude Code .mcp.json" />
                          </div>
                          <pre className="site-pre" tabIndex={0}><code>{claudeCodeJson}</code></pre>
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
                          <h4>Cursor</h4>
                          <span className={`site-badge ${clientStatus.cursor !== 'not tried yet' ? 'site-badge-ok' : ''}`}>{clientStatus.cursor}</span>
                        </div>
                        <p className="soft">
                          <b>Cursor needs a key:</b> redirect addresses like <code>cursor://</code> are refused by browser OAuth sign-in. Mint a guest token above or make a key on <Link href="/profile">Profile</Link>, run <code>{readToken}</code>, and launch Cursor from that shell. Source: <a href="https://cursor.com/docs/mcp/install-links" target="_blank" rel="noreferrer">Cursor MCP install links<span className="vh"> (opens in new tab)</span></a> (checked {DOCS_DATE}).
                        </p>
                        <div className="site-actions">
                          <a className="btn firm" href={cursorInstallUrl}>Add Twiggy to Cursor</a>
                        </div>
                        <p className="soft">Open <b>Cursor Settings &rarr; Tools &amp; MCP</b> and check that all {toolCount} tools appear.</p>
                      </div>
                      <div className="site-card">
                        <div className="docs-code">
                          <div className="docs-code-head">
                            <h4><code>.cursor/mcp.json</code></h4>
                            <CopyButton text={cursorJson} label="Copy config" what="Cursor mcp.json" />
                          </div>
                          <pre className="site-pre" tabIndex={0}><code>{cursorJson}</code></pre>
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
                          <h4>VS Code</h4>
                          <span className={`site-badge ${clientStatus.vscode !== 'not tried yet' ? 'site-badge-ok' : ''}`}>{clientStatus.vscode}</span>
                        </div>
                        <p className="soft">
                          Source: <a href="https://code.visualstudio.com/docs/copilot/customization/mcp-servers" target="_blank" rel="noreferrer">VS Code MCP Servers<span className="vh"> (opens in new tab)</span></a> (checked {DOCS_DATE}). Supports OAuth sign-in with <code>/mcp</code> or a bearer token via <code>.vscode/mcp.json</code> (with a password prompt so the key stays out of workspace files).
                        </p>
                        <ol className="site-ol">
                          <li>Save the JSON beside this panel to <code>.vscode/mcp.json</code> (or run <b>MCP: Add Server</b> with <code>{mcpUrl}</code>).</li>
                          <li>Log in via Twiggy OAuth if prompted, or paste your guest/profile key into <code>twiggy-token</code>.</li>
                        </ol>
                      </div>
                      <div className="site-card">
                        <div className="docs-code">
                          <div className="docs-code-head">
                            <h4><code>.vscode/mcp.json</code></h4>
                            <CopyButton text={vscodeJson} label="Copy config" what="VS Code mcp.json" />
                          </div>
                          <pre className="site-pre" tabIndex={0}><code>{vscodeJson}</code></pre>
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
                          <h4>Gemini CLI</h4>
                          <span className={`site-badge ${clientStatus['gemini-cli'] !== 'not tried yet' ? 'site-badge-ok' : ''}`}>{clientStatus['gemini-cli']}</span>
                        </div>
                        <p className="soft">
                          <b>The Gemini app takes own servers officially only in the US</b> (Source: <a href="https://support.google.com/gemini/answer/17209137" target="_blank" rel="noreferrer">Google Gemini Apps Help<span className="vh"> (opens in new tab)</span></a>, checked {DOCS_DATE}). <b>In India the way is Gemini CLI with a key.</b>
                        </p>
                        <p>
                          Gemini CLI may go straight from the bill to the order. Do not allow <code>place_order</code> before you have read the bill, and never choose to always allow it.
                        </p>
                        <p className="soft">
                          Source: <a href="https://geminicli.com/docs/tools/mcp-server.md" target="_blank" rel="noreferrer">Gemini CLI MCP docs<span className="vh"> (opens in new tab)</span></a> (checked {DOCS_DATE}). <code>httpUrl</code> is its field for Streamable HTTP, and it sends custom <code>headers</code>. Gemini CLI starts MCP servers only in trusted folders.
                        </p>
                        <div className="docs-code">
                          <div className="docs-code-head">
                            <span className="soft">Or add via CLI</span>
                            <CopyButton text={geminiAddCmd} label="Copy command" what="Gemini CLI add command" />
                          </div>
                          <pre className="site-pre" tabIndex={0}><code>{geminiAddCmd}</code></pre>
                        </div>
                      </div>
                      <div className="site-card">
                        <div className="docs-code">
                          <div className="docs-code-head">
                            <h4><code>~/.gemini/settings.json</code></h4>
                            <CopyButton text={geminiJson} label="Copy config" what="Gemini CLI settings.json" />
                          </div>
                          <pre className="site-pre" tabIndex={0}><code>{geminiJson}</code></pre>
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
                          <h4>MCP Inspector</h4>
                          <span className={`site-badge ${clientStatus.inspector !== 'not tried yet' ? 'site-badge-ok' : ''}`}>{clientStatus.inspector}</span>
                        </div>
                        <p className="soft">
                          <b>Browser UI: use proxy mode.</b> Direct browser mode fails on OAuth registration and token calls because those endpoints send no CORS headers.
                        </p>
                        <p className="soft">
                          Source: <a href="https://modelcontextprotocol.io/docs/2026-07-28/tools/inspector" target="_blank" rel="noreferrer">MCP Inspector docs<span className="vh"> (opens in new tab)</span></a> (checked {DOCS_DATE}). Run the CLI command beside this card with <code>@modelcontextprotocol/inspector@2.20.0</code>, or omit <code>--cli</code>, pick Streamable HTTP in proxy mode, and either sign in or add <code>Authorization: Bearer &lt;token&gt;</code>.
                        </p>
                      </div>
                      <div className="site-card">
                        <div className="docs-code">
                          <div className="docs-code-head">
                            <h4>CLI check</h4>
                            <CopyButton text={inspectorCmd} label="Copy command" what="MCP Inspector command" />
                          </div>
                          <pre className="site-pre" tabIndex={0}><code>{inspectorCmd}</code></pre>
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
                      <h4>Other clients and field differences</h4>
                      <p className="soft">
                        Each client names the HTTP address field differently and supports browser OAuth sign-in, a bearer key, or both:
                      </p>
                      <div className="docs-table-wrap" tabIndex={0} role="region" aria-label="Client configuration fields">
                        <table className="site-table site-table-blocks" role="table">
                          <thead role="rowgroup">
                            <tr role="row">
                              <th scope="col" role="columnheader">Client</th>
                              <th scope="col" role="columnheader">Where its config lives</th>
                              <th scope="col" role="columnheader">Address field</th>
                              <th scope="col" role="columnheader">Auth</th>
                            </tr>
                          </thead>
                          <tbody role="rowgroup">
                            <tr role="row">
                              <td role="cell">Claude (Web / Desktop / Mobile)</td>
                              <td role="cell" data-label="Config">Customize &rarr; Connectors &rarr; Add custom connector</td>
                              <td role="cell" data-label="Address field">Remote MCP server URL</td>
                              <td role="cell" data-label="Auth">OAuth sign-in (Connect &rarr; log in &rarr; Allow)</td>
                            </tr>
                            <tr role="row">
                              <td role="cell">ChatGPT (web)</td>
                              <td role="cell" data-label="Config">Plugins &rarr; plus button &rarr; Add custom MCP server</td>
                              <td role="cell" data-label="Address field">Server URL</td>
                              <td role="cell" data-label="Auth">OAuth sign-in (log in to Twiggy &rarr; Allow)</td>
                            </tr>
                            <tr role="row">
                              <td role="cell">Claude Code</td>
                              <td role="cell" data-label="Config"><code>claude mcp add</code> or <code>.mcp.json</code></td>
                              <td role="cell" data-label="Address field"><code>url</code> (with <code>&quot;type&quot;: &quot;http&quot;</code>)</td>
                              <td role="cell" data-label="Auth">OAuth sign-in (<code>/mcp</code> inside claude) or bearer key (<code>--header</code> / <code>headers.<wbr />Authorization</code>)</td>
                            </tr>
                            <tr role="row">
                              <td role="cell">Cursor</td>
                              <td role="cell" data-label="Config"><code>.cursor/<wbr />mcp.json</code> or <code>~/.cursor/<wbr />mcp.json</code></td>
                              <td role="cell" data-label="Address field"><code>url</code></td>
                              <td role="cell" data-label="Auth">Bearer key only (<code>headers.<wbr />Authorization</code>; <code>cursor://</code> OAuth redirects refused)</td>
                            </tr>
                            <tr role="row">
                              <td role="cell">VS Code</td>
                              <td role="cell" data-label="Config"><code>.vscode/<wbr />mcp.json</code></td>
                              <td role="cell" data-label="Address field"><code>url</code> (with <code>&quot;type&quot;: &quot;http&quot;</code>)</td>
                              <td role="cell" data-label="Auth">OAuth sign-in or bearer key (<code>headers.<wbr />Authorization</code>)</td>
                            </tr>
                            <tr role="row">
                              <td role="cell">Gemini CLI</td>
                              <td role="cell" data-label="Config"><code>~/.gemini/<wbr />settings.json</code> or <code>.gemini/<wbr />settings.json</code></td>
                              <td role="cell" data-label="Address field"><code>httpUrl</code></td>
                              <td role="cell" data-label="Auth">Bearer key (<code>headers.<wbr />Authorization</code>; standard way in India)</td>
                            </tr>
                            <tr role="row">
                              <td role="cell">MCP Inspector</td>
                              <td role="cell" data-label="Config">Browser UI (proxy mode) or CLI flags</td>
                              <td role="cell" data-label="Address field"><code>--cli &quot;&lt;url&gt;&quot; --transport http</code></td>
                              <td role="cell" data-label="Auth">Proxy mode OAuth sign-in or <code>--header &quot;Authorization: Bearer …&quot;</code></td>
                            </tr>
                            <tr role="row">
                              <td role="cell">Generic HTTP client</td>
                              <td role="cell" data-label="Config"><code>POST /mcp</code> JSON-RPC 2.0</td>
                              <td role="cell" data-label="Address field">Endpoint URL</td>
                              <td role="cell" data-label="Auth">OAuth sign-in (PKCE) or <code>Authorization: Bearer &lt;token&gt;</code></td>
                            </tr>
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </details>

            <details className="site-details">
              <summary><span>Something does not work</span></summary>
              <div className="site-details-body">
                <ul className="site-ul">
                  <li>
                    <b>Claude or ChatGPT sign-in fails or says it cannot reach the server:</b> External web assistants connect from the provider&apos;s cloud, so <code>127.0.0.1</code> or <code>localhost</code> does not work&mdash;use the hosted HTTPS address. On Claude&apos;s free plan, remove an existing custom connector if its one slot is full. In Twiggy <Link href="/profile">Profile</Link>, check listed connections or click <b>Disconnect</b> and connect again.
                  </li>
                  <li>
                    <b>Cursor redirect or browser MCP Inspector fails during OAuth sign-in:</b> Cursor needs a key because custom <code>cursor://</code> redirect URLs are refused. In the browser MCP Inspector UI, switch to <b>proxy mode</b> because direct browser calls get no CORS headers on registration and token endpoints.
                  </li>
                  <li>
                    <b>401 Unauthorized (<code>Unknown, revoked or expired token</code>):</b> <code>/mcp</code> returns HTTP <code>401</code> with <code>WWW-Authenticate</code> when the token is missing, malformed, or inactive. Check that your client expands <code>$TWIGGY_TOKEN</code> (or <code>$&#123;env:TWIGGY_TOKEN&#125;</code> in Cursor) and sends <code>Bearer </code>. A refused token never falls back to a guest user.
                  </li>
                  <li>
                    <b>Expired or revoked token:</b> Guest and account tokens expire on <code>{TEST_TOKEN_LIFETIME_END}</code>, or immediately when ended on <Link href="/profile">Profile</Link>. Mint a fresh guest token under <i>Programs that take a key</i> or create a new key on Profile.
                  </li>
                  <li>
                    <b>Tools do not show up in the client:</b> Twiggy serves Streamable HTTP at <code>/mcp</code>, not stdio or SSE. Gemini CLI keeps MCP servers off in untrusted folders; VS Code needs <code>&quot;type&quot;: &quot;http&quot;</code>. Both handshake and stateless clients receive all {toolCount} tools.
                  </li>
                  <li>
                    <b>Wrong field name (<code>INVALID_INPUT</code> or <code>ignored_arguments</code>):</b> <code>renameArguments()</code> maps common aliases (<code>dishId</code> &rarr; <code>dish_id</code>, <code>qty</code> &rarr; <code>quantity</code>, <code>budget</code> &rarr; <code>max_total</code>), but unknown names that look like food rules or limits (such as <code>gluten_free</code>) are refused with <code>INVALID_INPUT</code> so a rule is never silently ignored.
                  </li>
                  <li>
                    <b>Too many requests (<code>429 RATE_LIMITED</code> or <code>DAILY_LIMIT</code>):</b> <code>POST /api/eval/token</code> allows at most {TEST_TOKENS_PER_WINDOW} guest tokens per IP in {TEST_TOKEN_WINDOW_MINUTES} minutes, and web chat allows {CHAT_MESSAGES_PER_DAY} messages per user in 24 hours. Direct <code>/mcp</code> tool calls have no per-minute limit.
                  </li>
                </ul>
              </div>
            </details>
          </div>
        </div>
      </section>

      <section className="site-band" aria-labelledby="tried-by-us">
        <div className="site-wrap site-stack">
          <div className="site-band-head">
            <h2 id="tried-by-us">Tried by us</h2>
            <p className="soft">
              Only clients actually run and verified by us carry a date; everything else stays &ldquo;not tried yet&rdquo;.
            </p>
          </div>
          <div className="docs-table-wrap" tabIndex={0} role="region" aria-label="Clients tried by us">
            <table className="site-table site-table-blocks" role="table">
              <thead role="rowgroup">
                <tr role="row">
                  <th scope="col" role="columnheader">Client</th>
                  <th scope="col" role="columnheader">Tried by us</th>
                  <th scope="col" role="columnheader">Needs</th>
                </tr>
              </thead>
              <tbody role="rowgroup">
                {clients.map(({ name, status, needs }, idx) => (
                  <tr key={idx} role="row">
                    <td role="cell">{name}</td>
                    <td role="cell" data-label="Tried by us">{status}</td>
                    <td role="cell" data-label="Needs">{needs}</td>
                  </tr>
                ))}
              </tbody>
            </table>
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
