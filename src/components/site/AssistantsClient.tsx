'use client';

import Link from 'next/link';
import { useState, useSyncExternalStore, type KeyboardEvent } from 'react';
import { createGuestToken } from '@/components/lib/api';
import { ALLERGENS, CITIES, DIETS, type Allergen, type City, type Diet } from '@/contract';
import { CopyButton } from './CopyButton';

type ClientId = 'claude' | 'cursor' | 'vscode' | 'inspector';

const TABS: { id: ClientId; label: string; tested: boolean }[] = [
  { id: 'claude', label: 'Claude', tested: false },
  { id: 'cursor', label: 'Cursor', tested: false },
  { id: 'vscode', label: 'VS Code', tested: false },
  { id: 'inspector', label: 'MCP Inspector', tested: true },
];

const DOCS_DATE = '25 December 2026';

function toBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

const noopSubscribe = () => () => {};

export function AssistantsClient({ defaultOrigin }: { defaultOrigin: string }) {
  const origin = useSyncExternalStore(noopSubscribe, () => window.location.origin, () => defaultOrigin);
  const [tab, setTab] = useState<ClientId>('claude');

  const [city, setCity] = useState<City>('Bengaluru');
  const [diet, setDiet] = useState<Diet>('veg');
  const [allergens, setAllergens] = useState<Allergen[]>(['peanut']);
  const [budgetText, setBudgetText] = useState('500');

  const [busy, setBusy] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const mcpUrl = `${origin}/mcp`;

  function toggleAllergen(item: Allergen) {
    setAllergens((prev) => (prev.includes(item) ? prev.filter((a) => a !== item) : [...prev, item]));
  }

  async function makeToken() {
    setBusy(true);
    setError(null);
    const parsedBudget = budgetText.trim() ? Number(budgetText.trim()) : null;
    if (parsedBudget !== null && (!Number.isInteger(parsedBudget) || parsedBudget <= 0 || parsedBudget > 100_000)) {
      setBusy(false);
      setError('Budget must be a whole number between 1 and 100000, or left blank.');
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

  function onTabKey(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      setTab(TABS[(index + 1) % TABS.length]!.id);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      setTab(TABS[(index - 1 + TABS.length) % TABS.length]!.id);
    } else if (event.key === 'Home') {
      event.preventDefault();
      setTab(TABS[0]!.id);
    } else if (event.key === 'End') {
      event.preventDefault();
      setTab(TABS[TABS.length - 1]!.id);
    }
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

  const inspectorCmd = `export TWIGGY_URL="${origin}"\nexport TWIGGY_TOKEN="<your-token>"\nnpx --yes @modelcontextprotocol/inspector@2.20.0 \\\n  --cli "$TWIGGY_URL/mcp" --transport http \\\n  --method tools/list --header "Authorization: Bearer $TWIGGY_TOKEN"`;

  return (
    <>
      <section className="site-band" aria-labelledby="token-step">
        <div className="site-wrap site-two">
          <div className="site-stack">
            <h2 id="token-step">1. Get a guest token</h2>
            <p className="soft">
              Choose the rules for a fresh guest session and generate a bearer token through <code>POST /api/eval/token</code>. Each token is shown once and stored as a SHA-256 hash on the server. Signed-in accounts can also create and revoke keys from <Link href="/profile">Profile</Link>.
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
                  {DIETS.map((d) => <option key={d} value={d}>{d}</option>)}
                </select>
              </div>
              <div className="site-control">
                <label htmlFor="guest-budget">Budget (rupees)</label>
                <input
                  id="guest-budget"
                  inputMode="numeric"
                  value={budgetText}
                  onChange={(e) => setBudgetText(e.target.value.replace(/\D/g, ''))}
                  placeholder="500"
                />
              </div>
            </div>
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
                type="button"
                className="btn live ready"
                aria-busy={busy || undefined}
                onClick={() => void makeToken()}
              >
                <span className="lbl">Get a guest token</span>
                <i className="spin" aria-hidden="true" />
              </button>
            </div>
            {error && <p className="site-hint" role="alert">{error}</p>}
          </div>

          <div className="site-card">
            <h3>Endpoint and token</h3>
            <p className="soft">MCP Streamable HTTP address</p>
            <div className="code">
              <code>{mcpUrl}</code>
              <CopyButton text={mcpUrl} what="MCP endpoint URL" />
            </div>
            {token ? (
              <div className="site-stack" role="status">
                <p className="soft">Your guest token (shown once — works until 7 Feb 2027)</p>
                <div className="code">
                  <code>{token}</code>
                  <CopyButton text={token} what="guest bearer token" />
                </div>
              </div>
            ) : (
              <p className="soft">Press &ldquo;Get a guest token&rdquo; to mint a bearer token for these rules. It appears here once and is never saved in the browser.</p>
            )}
          </div>
        </div>
      </section>

      <section className="site-band" aria-labelledby="client-step">
        <div className="site-wrap site-stack">
          <div className="site-band-head">
            <h2 id="client-step">2. Connect your client</h2>
            <p className="soft">
              Each setup below follows the client&apos;s official documentation as read on {DOCS_DATE}. Clients we could not connect directly from this environment are marked &ldquo;Not tested by us&rdquo;.
            </p>
          </div>

          <div className="site-tabs" role="tablist" aria-label="MCP clients">
            {TABS.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                id={`tab-${item.id}`}
                aria-selected={tab === item.id}
                aria-controls={`panel-${item.id}`}
                tabIndex={tab === item.id ? 0 : -1}
                className="chip"
                onClick={() => setTab(item.id)}
                onKeyDown={(e) => onTabKey(e, idx)}
              >
                <span>{item.label}</span>
                <small>{item.tested ? 'Tested locally' : 'Not tested by us'}</small>
              </button>
            ))}
          </div>

          <div
            id="panel-claude"
            role="tabpanel"
            aria-labelledby="tab-claude"
            hidden={tab !== 'claude'}
            className="site-card site-panel"
          >
            <div className="site-panel-head">
              <h3>Claude (Desktop &amp; Web Custom Connectors)</h3>
              <span className="site-badge">Not tested by us</span>
            </div>
            <p className="soft">
              Source: <a href="https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp" target="_blank" rel="noreferrer">Claude Help — Custom connectors using remote MCP</a> (checked {DOCS_DATE}). Claude connects from Anthropic&apos;s cloud, so use the hosted HTTPS endpoint rather than <code>127.0.0.1</code>.
            </p>
            <ol className="site-ol">
              <li>Open Claude, go to <b>Customize</b> &rarr; <b>Connectors</b>, and click <b>Add custom connector</b> (Team/Enterprise owners add it under Organization settings first).</li>
              <li>Paste <code>{mcpUrl}</code> as the remote MCP server URL and continue.</li>
              <li>Choose <b>API key</b> (or Bearer authentication) and paste your token. Send as <code>Authorization: Bearer</code> (Claude adds the <code>Bearer</code> prefix itself when using the Bearer option).</li>
              <li>In a chat, open <b>+</b> &rarr; <b>Connectors</b>, enable Twiggy, and ask for a dish.</li>
            </ol>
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
                <span className="site-badge">Not tested by us</span>
              </div>
              <p className="soft">
                Source: <a href="https://cursor.com/docs/mcp/install-links" target="_blank" rel="noreferrer">Cursor MCP install links</a> &amp; <a href="https://cursor.com/guides/coding-agent-mcp" target="_blank" rel="noreferrer">MCP guide</a> (checked {DOCS_DATE}). Set <code>TWIGGY_TOKEN</code> in your shell before opening Cursor; the install link never contains a token.
              </p>
              <div className="site-actions">
                <a className="btn firm" href={cursorInstallUrl}>Add Twiggy to Cursor</a>
              </div>
              <p className="soft">Check <b>Cursor Settings &rarr; Tools &amp; MCP</b> to confirm all 9 tools appear before ordering.</p>
            </div>
            <div className="site-card">
              <h3>Or add to <code>.cursor/mcp.json</code></h3>
              <pre className="site-pre"><code>{cursorJson}</code></pre>
              <div className="site-actions">
                <CopyButton text={cursorJson} label="Copy config" what="Cursor mcp.json configuration" />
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
                <span className="site-badge">Not tested by us</span>
              </div>
              <p className="soft">
                Source: <a href="https://code.visualstudio.com/docs/copilot/customization/mcp-servers" target="_blank" rel="noreferrer">VS Code MCP Servers documentation</a> (checked {DOCS_DATE}). Uses <code>&quot;type&quot;: &quot;http&quot;</code> and an encrypted prompt input so your token is never stored in workspace JSON.
              </p>
              <ol className="site-ol">
                <li>Save the JSON beside this panel into <code>.vscode/mcp.json</code> (or run <b>Chat: Open Customizations</b> &rarr; <b>MCP Servers</b> &rarr; <b>Add Server</b>).</li>
                <li>When VS Code prompts for <code>twiggy-token</code>, paste your guest or profile token.</li>
              </ol>
            </div>
            <div className="site-card">
              <h3><code>.vscode/mcp.json</code></h3>
              <pre className="site-pre"><code>{vscodeJson}</code></pre>
              <div className="site-actions">
                <CopyButton text={vscodeJson} label="Copy config" what="VS Code mcp.json configuration" />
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
                <span className="site-badge site-badge-ok">Tested locally</span>
              </div>
              <p className="soft">
                Source: <a href="https://modelcontextprotocol.io/docs/2026-07-28/tools/inspector" target="_blank" rel="noreferrer">MCP Inspector documentation</a> (checked {DOCS_DATE}). We ran <code>@modelcontextprotocol/inspector@2.20.0</code> against the local built server: both modern Streamable HTTP and legacy handshake modes list all 9 tools with zero schema errors and complete a full <code>preview_order</code> &rarr; <code>place_order</code> &rarr; <code>track_order</code> flow.
              </p>
              <p className="soft">Run <code>npx @modelcontextprotocol/inspector</code> without <code>--cli</code> to open the browser UI and connect over Streamable HTTP with an <code>Authorization: Bearer &lt;token&gt;</code> header.</p>
            </div>
            <div className="site-card">
              <h3>CLI command</h3>
              <pre className="site-pre"><code>{inspectorCmd}</code></pre>
              <div className="site-actions">
                <CopyButton text={inspectorCmd} label="Copy command" what="MCP Inspector CLI command" />
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
