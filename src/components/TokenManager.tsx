'use client';

import { useEffect, useState } from 'react';
import type { Refusal } from '@/contract';
import { createApiToken, revokeApiTokens } from './lib/api';
import { authClient, clearGuestToken, getGuestToken } from './lib/auth-client';

type TokenManagerProps = {
  onRefusal: (refusal: Refusal) => void;
};

export function TokenManager({ onRefusal }: TokenManagerProps) {
  const { data: session, isPending } = authClient.useSession();
  const [hasGuest, setHasGuest] = useState(false);
  const [mcpToken, setMcpToken] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const sync = () => setHasGuest(Boolean(getGuestToken()));
    sync();
    window.addEventListener('twiggy-auth-change', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('twiggy-auth-change', sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const isGuestOnly = !isPending && !session?.user && hasGuest;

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
    if (isGuestOnly) return;
    setBusy(true);
    setNotice(null);
    const res = await revokeApiTokens();
    setBusy(false);
    if (!res.ok) {
      onRefusal(res.refusal);
      return;
    }
    if (!session?.user && hasGuest) {
      clearGuestToken();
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
      {isGuestOnly && (
        <p className="mt-[var(--space-xs)] text-sm text-[var(--color-warn)]">
          Guest sessions authenticate with a bearer token. Revoking all tokens is disabled for guests so you do not lose this session; sign up to manage revocable tokens, or use Sign out to leave.
        </p>
      )}
      <div className="mt-[var(--space-sm)] flex flex-wrap gap-[var(--space-sm)]">
        <button type="button" disabled={busy} onClick={handleMint} className="btn-quiet">
          Create MCP token
        </button>
        <button
          type="button"
          disabled={busy || isGuestOnly || (isPending && hasGuest)}
          onClick={handleRevoke}
          className="btn-danger"
        >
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
