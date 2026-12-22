'use client';

import { useState } from 'react';
import type { Refusal } from '@/contract';
import { createApiToken, revokeApiTokens } from './lib/api';

type TokenManagerProps = {
  onRefusal: (refusal: Refusal) => void;
};

export function TokenManager({ onRefusal }: TokenManagerProps) {
  const [mcpToken, setMcpToken] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleMint() {
    setBusy(true);
    setNotice(null);
    const res = await createApiToken();
    setBusy(false);
    if (!res.ok) {
      onRefusal(res.refusal);
      return;
    }
    setMcpToken(res.token);
    setNotice(`Token created (expires ${res.expires_at.slice(0, 10)}). Copy it now; it is shown once.`);
  }

  async function handleRevoke() {
    setBusy(true);
    setNotice(null);
    const res = await revokeApiTokens();
    setBusy(false);
    if (!res.ok) {
      onRefusal(res.refusal);
      return;
    }
    setMcpToken(null);
    setNotice(`Revoked ${res.revoked} bearer token(s).`);
  }

  return (
    <section className="ledger-well p-[var(--space-lg)]">
      <h2 className="text-lg font-semibold text-[var(--color-ink)]">MCP bearer tokens</h2>
      <p className="mt-[var(--space-2xs)] text-sm text-[var(--color-ink-2)]">
        Generate a bearer token to connect Claude Desktop, Cursor, or the MCP Inspector to /mcp.
      </p>
      <div className="mt-[var(--space-sm)] flex flex-wrap gap-[var(--space-sm)]">
        <button type="button" disabled={busy} onClick={handleMint} className="btn-quiet">
          Create MCP token
        </button>
        <button type="button" disabled={busy} onClick={handleRevoke} className="btn-danger">
          Revoke all tokens
        </button>
      </div>
      {notice && <p className="mt-[var(--space-sm)] text-sm text-[var(--color-ink)]">{notice}</p>}
      {mcpToken && (
        <pre className="mono-id mt-[var(--space-xs)] overflow-x-auto rounded-[var(--radius-sm)] border border-[var(--color-rule)] bg-[var(--color-surface)] p-[var(--space-sm)] text-xs text-[var(--color-ink)]">
          {mcpToken}
        </pre>
      )}
    </section>
  );
}
