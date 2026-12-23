'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import { fetchProfile } from '@/components/lib/api';
import { authClient, clearGuestToken } from '@/components/lib/auth-client';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    if (!email.includes('@')) {
      setError('Enter your email address.');
      return;
    }
    if (!password) {
      setError('Enter your password.');
      return;
    }

    setSubmitting(true);
    try {
      const { error: authError } = await authClient.signIn.email({
        email: email.trim(),
        password,
      });

      if (authError) {
        setError(authError.message || 'Email or password did not match.');
        setSubmitting(false);
        return;
      }

      clearGuestToken();
      const profileRes = await fetchProfile();
      if (!profileRes.ok && profileRes.refusal.code === 'PROFILE_MISSING') {
        router.push('/profile');
      } else {
        router.push('/chat');
      }
      router.refresh();
    } catch {
      setError('Could not reach the server. Check your connection and try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="container-ledger py-[var(--space-xl)]">
      <div className="mx-auto max-w-md ledger-card p-[var(--space-lg)]">
        <h1 className="text-2xl font-semibold text-[var(--color-ink)]">Log in to Twiggy Genie</h1>
        <p className="mt-[var(--space-xs)] text-sm text-[var(--color-ink-2)]">
          Sign in to open your saved profile, cart, and order simulator.
        </p>

        <form onSubmit={handleSubmit} className="mt-[var(--space-lg)] flex flex-col gap-[var(--space-md)]" noValidate>
          <div>
            <label htmlFor="login-email" className="block text-sm font-semibold text-[var(--color-ink)]">
              Email (required)
            </label>
            <input
              id="login-email"
              name="email"
              type="email"
              autoComplete="email"
              required
              aria-required="true"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="asha@example.com"
              className="field-input mt-[var(--space-2xs)]"
            />
          </div>

          <div>
            <label htmlFor="login-password" className="block text-sm font-semibold text-[var(--color-ink)]">
              Password (required)
            </label>
            <input
              id="login-password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              aria-required="true"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="field-input mt-[var(--space-2xs)]"
            />
          </div>

          <div className="min-h-[1lh]" aria-live="polite">
            {error && (
              <p role="alert" className="text-sm font-semibold text-[var(--color-error)]">
                {error}
              </p>
            )}
          </div>

          <button type="submit" disabled={submitting} aria-busy={submitting} className="btn-primary w-full">
            {submitting ? 'Signing in…' : 'Log in'}
          </button>
        </form>

        <div className="mt-[var(--space-md)] flex flex-wrap items-center justify-between gap-[var(--space-sm)] text-sm text-[var(--color-ink-2)]">
          <span>
            New here?{' '}
            <Link href="/signup" className="font-semibold text-[var(--color-accent)] underline underline-offset-4">
              Sign up
            </Link>
          </span>
          <Link href="/" className="font-semibold text-[var(--color-ink)] underline underline-offset-4">
            Try as guest
          </Link>
        </div>
      </div>
    </div>
  );
}
