'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import { authClient, clearGuestToken } from '@/components/lib/auth-client';

export default function SignUpPage() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    if (name.trim().length < 2) {
      setError('Enter your name (at least 2 characters).');
      return;
    }
    if (!email.includes('@')) {
      setError('Enter a valid email address.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }

    setSubmitting(true);
    try {
      const { error: authError } = await authClient.signUp.email({
        name: name.trim(),
        email: email.trim(),
        password,
      });

      if (authError) {
        setError(authError.message || 'Sign-up failed. Try another email.');
        setSubmitting(false);
        return;
      }

      clearGuestToken();
      router.push('/profile');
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
        <h1 className="text-2xl font-semibold text-[var(--color-ink)]">Create your Twiggy Genie account</h1>
        <p className="mt-[var(--space-xs)] text-sm text-[var(--color-ink-2)]">
          Next, set your delivery city, diet, and allergens in your profile.
        </p>

        <form onSubmit={handleSubmit} className="mt-[var(--space-lg)] flex flex-col gap-[var(--space-md)]" noValidate>
          <div>
            <label htmlFor="signup-name" className="block text-sm font-semibold text-[var(--color-ink)]">
              Name (required)
            </label>
            <input
              id="signup-name"
              name="name"
              type="text"
              autoComplete="name"
              required
              aria-required="true"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Asha Rao"
              className="field-input mt-[var(--space-2xs)]"
            />
          </div>

          <div>
            <label htmlFor="signup-email" className="block text-sm font-semibold text-[var(--color-ink)]">
              Email (required)
            </label>
            <input
              id="signup-email"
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
            <label htmlFor="signup-password" className="block text-sm font-semibold text-[var(--color-ink)]">
              Password (required, 8+ characters)
            </label>
            <input
              id="signup-password"
              name="password"
              type="password"
              autoComplete="new-password"
              minLength={8}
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
            {submitting ? 'Creating account…' : 'Sign up'}
          </button>
        </form>

        <p className="mt-[var(--space-md)] text-sm text-[var(--color-ink-2)]">
          Already have an account?{' '}
          <Link href="/login" className="font-semibold text-[var(--color-accent)] underline underline-offset-4">
            Log in
          </Link>
        </p>
      </div>
    </div>
  );
}
