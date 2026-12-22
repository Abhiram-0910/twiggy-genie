'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { createGuestToken } from './lib/api';
import { setGuestToken } from './lib/auth-client';

export function GuestStartButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleStart() {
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
    setGuestToken(result.token);
    router.push('/chat');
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
      {error && (
        <p role="alert" className="text-sm font-semibold text-[var(--color-error)]">
          {error}
        </p>
      )}
    </div>
  );
}
