'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type FormEvent, useEffect, useState } from 'react';
import { MAX_MESSAGE_CHARS } from '@/contract';
import { createGuestToken, fetchCart } from './lib/api';
import { authClient, clearGuestToken, getGuestToken, setGuestToken } from './lib/auth-client';
import { DEFAULT_CHAT_PROMPT } from './lib/parse-request';

export const PENDING_CHAT_PROMPT_KEY = 'twiggy_pending_prompt';

type GuestStartButtonProps = {
  showPromptBox?: boolean;
};

export function GuestStartButton({ showPromptBox = false }: GuestStartButtonProps) {
  const router = useRouter();
  const { data: session, isPending } = authClient.useSession();
  const [prompt, setPrompt] = useState(DEFAULT_CHAT_PROMPT);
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

  function savePendingPrompt() {
    if (!showPromptBox) return;
    const trimmed = prompt.trim();
    if (!trimmed) return;
    try {
      window.sessionStorage.setItem(PENDING_CHAT_PROMPT_KEY, trimmed);
    } catch {
      // Ignore storage errors.
    }
  }

  async function startGuestSession(signedIn = Boolean(session?.user)) {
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
    if (signedIn) {
      // A guest token next to a living login would show one person's name over another one's cart.
      const signedOut = await authClient.signOut().then(({ error: fault }) => !fault, () => false);
      if (!signedOut) {
        setError('Could not sign you out, so your session was kept. Please try again.');
        setBusy(false);
        return;
      }
    }
    clearGuestToken();
    setGuestToken(result.token);
    savePendingPrompt();
    setConfirmReplace(false);
    router.push('/chat');
    router.refresh();
  }

  async function handleTrigger() {
    if (showPromptBox && !prompt.trim()) {
      setError('Enter what you would like to order first.');
      return;
    }
    if (busy) return;
    setBusy(true);
    const signedIn = Boolean(isPending ? (await authClient.getSession().catch(() => null))?.data?.user : session?.user);
    if (signedIn && !confirmReplace) {
      setConfirmReplace(true);
      setBusy(false);
      return;
    }
    if (!signedIn && hasGuest && !confirmReplace) {
      const cartRes = await fetchCart();
      if (cartRes.ok && cartRes.item_count === 0) {
        savePendingPrompt();
        setBusy(false);
        router.push('/chat');
        router.refresh();
        return;
      }
      if (!cartRes.ok && cartRes.refusal.code === 'UNAUTHENTICATED') {
        await startGuestSession(false);
        return;
      }
      setConfirmReplace(true);
      setBusy(false);
      return;
    }
    await startGuestSession(signedIn);
  }

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void handleTrigger();
  }

  return (
    <div className="w-full flex flex-col items-start gap-[var(--space-sm)]">
      {showPromptBox ? (
        <form onSubmit={handleSubmit} className="w-full ledger-card p-[var(--space-md)] flex flex-col gap-[var(--space-sm)]">
          <label htmlFor="home-prompt" className="text-sm font-semibold text-[var(--color-ink)]">
            Try a real order request
          </label>
          <textarea
            id="home-prompt"
            rows={3}
            maxLength={MAX_MESSAGE_CHARS}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            className="field-input min-h-[5.5rem] sm:min-h-[4.25rem] resize-y"
          />
          <div className="flex flex-wrap items-center gap-[var(--space-sm)]">
            <button
              type="submit"
              disabled={busy}
              aria-busy={busy}
              className="btn-primary"
            >
              {busy ? 'Opening guest session…' : 'Try as guest'}
            </button>
            <Link href="/login" className="text-sm font-semibold text-[var(--color-ink)] underline underline-offset-4 px-[var(--space-xs)] py-[var(--space-xs)]">
              Log in
            </Link>
            <Link href="/signup" className="text-sm font-semibold text-[var(--color-ink-2)] underline underline-offset-4 px-[var(--space-xs)] py-[var(--space-xs)]">
              Create an account
            </Link>
          </div>
        </form>
      ) : (
        <button
          type="button"
          onClick={() => void handleTrigger()}
          disabled={busy}
          aria-busy={busy}
          className="btn-primary"
        >
          {busy ? 'Opening guest session…' : 'Try as guest'}
        </button>
      )}

      <p className="text-sm text-[var(--color-ink-2)]">
        Starts in Bengaluru with no diet or allergy limits and a ₹500 budget. Your message sets the rules for this order, or save defaults in your profile.
      </p>

      {confirmReplace && activeLabel && (
        <div
          role="alertdialog"
          aria-labelledby="replace-session-title"
          className="w-full rounded-[var(--radius-card)] border border-[var(--color-warn)] bg-[var(--color-warn-soft)] p-[var(--space-md)] text-sm text-[var(--color-ink)]"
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
              className="btn-primary min-h-11 px-[var(--space-md)] text-sm"
            >
              {busy ? 'Starting…' : 'Yes, start fresh guest'}
            </button>
            <Link
              href="/chat"
              onClick={savePendingPrompt}
              className="btn-quiet min-h-11 px-[var(--space-md)] text-sm"
            >
              Keep current session
            </Link>
            <button
              type="button"
              disabled={busy}
              onClick={() => setConfirmReplace(false)}
              className="btn-quiet min-h-11 px-[var(--space-md)] text-sm"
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
