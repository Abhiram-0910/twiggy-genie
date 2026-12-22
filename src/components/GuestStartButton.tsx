'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { createGuestToken } from './lib/api';
import { authClient, clearGuestToken, getGuestToken, setGuestToken } from './lib/auth-client';

export function GuestStartButton() {
  const router = useRouter();
  const { data: session } = authClient.useSession();
  const [hasGuest, setHasGuest] = useState(false);
  const [confirmReplace, setConfirmReplace] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

  const activeLabel = session?.user?.name || session?.user?.email || (hasGuest ? 'a guest session' : null);

  async function startGuestSession() {
    setBusy(true);
    setError(null);
    const result = await createGuestToken({
      city: 'Bengaluru',
      diet: 'nonveg',
      allergens: [],
      budget: 500,
    });
    if (!result.ok) {
      setError(result.refusal.message);
      setBusy(false);
      return;
    }
    if (session?.user) {
      try {
        await authClient.signOut();
      } catch {
        // Proceed with the fresh guest token even if cookie sign-out could not complete.
      }
    }
    clearGuestToken();
    setGuestToken(result.token);
    setConfirmReplace(false);
    router.push('/chat');
    router.refresh();
  }

  function handleStart() {
    if (activeLabel && !confirmReplace) {
      setConfirmReplace(true);
      return;
    }
    void startGuestSession();
  }

  return (
    <div className="flex flex-col items-start gap-[var(--space-xs)]">
      <button
        type="button"
        onClick={handleStart}
        disabled={busy}
        aria-busy={busy}
        className="btn-primary"
      >
        {busy ? 'Opening guest session…' : 'Try as guest'}
      </button>
      <p className="text-sm text-[var(--color-ink-2)]">
        Starts in Bengaluru with no diet or allergy limits and a ₹500 budget. Name your rules in the chat or save them in the profile.
      </p>
      {confirmReplace && activeLabel && (
        <div
          role="alertdialog"
          aria-labelledby="replace-session-title"
          className="mt-[var(--space-xs)] rounded-[var(--radius-card)] border border-[var(--color-warn)] bg-[var(--color-warn-soft)] p-[var(--space-md)] text-sm text-[var(--color-ink)]"
        >
          <p id="replace-session-title" className="font-semibold">
            Replace your active session ({activeLabel})?
          </p>
          <p className="mt-[var(--space-2xs)] text-[var(--color-ink-2)]">
            Starting a new guest session switches away from your current cart and profile.
          </p>
          <div className="mt-[var(--space-sm)] flex flex-wrap gap-[var(--space-sm)]">
            <button
              type="button"
              disabled={busy}
              aria-busy={busy}
              onClick={() => void startGuestSession()}
              className="btn-primary min-h-10 px-[var(--space-md)] text-sm"
            >
              {busy ? 'Starting…' : 'Yes, start fresh guest'}
            </button>
            <Link href="/chat" className="btn-quiet min-h-10 px-[var(--space-md)] text-sm">
              Keep current session
            </Link>
            <button
              type="button"
              disabled={busy}
              onClick={() => setConfirmReplace(false)}
              className="btn-quiet min-h-10 px-[var(--space-md)] text-sm"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm font-semibold text-[var(--color-error)]">
          {error}
        </p>
      )}
    </div>
  );
}
