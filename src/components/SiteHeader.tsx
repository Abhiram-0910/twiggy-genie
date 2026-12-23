'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { authClient, clearGuestToken, getGuestToken } from './lib/auth-client';

const NAV_ITEMS = [
  { href: '/chat', label: 'Chat' },
  { href: '/group', label: 'Group' },
  { href: '/orders', label: 'Orders' },
  { href: '/profile', label: 'Profile' },
];

export function SiteHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const { data: session } = authClient.useSession();
  const [hasGuest, setHasGuest] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);

  useEffect(() => {
    const sync = () => setHasGuest(Boolean(getGuestToken()));
    sync();
    window.addEventListener('twiggy-auth-change', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('twiggy-auth-change', sync);
      window.removeEventListener('storage', sync);
    };
  }, [pathname]);

  async function handleSignOut() {
    setSigningOut(true);
    setSignOutError(null);
    try {
      if (session?.user) {
        const res = await authClient.signOut();
        if (res && typeof res === 'object' && 'error' in res && res.error) {
          setSignOutError((res.error as { message?: string }).message || 'Could not sign out. Try again.');
          return;
        }
      }
      clearGuestToken();
      setMenuOpen(false);
      router.push('/');
      router.refresh();
    } catch {
      setSignOutError('Could not reach the server to sign out. Try again.');
    } finally {
      setSigningOut(false);
    }
  }

  const userLabel = session?.user?.name || session?.user?.email || (hasGuest ? 'Guest session' : null);

  return (
    <header className="border-b border-[var(--color-rule)] bg-[var(--color-paper)]">
      <div className="container-ledger flex min-h-11 sm:min-h-14 items-center justify-between gap-[var(--space-md)]">
        <Link
          href="/"
          className="flex items-center gap-[var(--space-xs)] font-display text-xl font-bold tracking-tight text-[var(--color-ink)] no-underline whitespace-nowrap"
          aria-label="Twiggy Genie home"
        >
          <span
            className="inline-block h-3 w-3 rounded-xs bg-[var(--color-accent)]"
            aria-hidden="true"
          />
          Twiggy Genie
        </Link>

        <nav aria-label="Primary" className="hidden md:flex items-center gap-[var(--space-lg)]">
          {NAV_ITEMS.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`py-[var(--space-xs)] text-base no-underline whitespace-nowrap transition-colors ${
                  active
                    ? 'font-semibold text-[var(--color-accent)] underline underline-offset-4 decoration-2'
                    : 'text-[var(--color-ink-2)] hover:text-[var(--color-ink)]'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="hidden md:flex items-center gap-[var(--space-sm)]">
          {userLabel ? (
            <>
              <span className="text-sm text-[var(--color-ink-2)] max-w-44 truncate">{userLabel}</span>
              <button type="button" disabled={signingOut} aria-busy={signingOut} onClick={handleSignOut} className="btn-quiet min-h-10 px-[var(--space-sm)] text-sm">
                {signingOut ? 'Signing out…' : 'Sign out'}
              </button>
            </>
          ) : (
            <>
              <Link href="/login" className="text-sm font-semibold text-[var(--color-ink-2)] hover:text-[var(--color-ink)] no-underline whitespace-nowrap px-[var(--space-xs)] py-[var(--space-xs)]">
                Log in
              </Link>
              <Link href="/signup" className="btn-quiet min-h-10 px-[var(--space-sm)] text-sm">
                Sign up
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          className="btn-quiet md:hidden min-h-11 px-[var(--space-sm)] text-sm"
          aria-expanded={menuOpen}
          aria-controls="mobile-nav"
          onClick={() => setMenuOpen((prev) => !prev)}
        >
          {menuOpen ? 'Close' : 'Menu'}
        </button>
      </div>

      {menuOpen && (
        <nav
          id="mobile-nav"
          aria-label="Mobile navigation"
          className="md:hidden border-t border-[var(--color-rule)] bg-[var(--color-surface)] px-[var(--space-md)] py-[var(--space-md)]"
        >
          <ul className="flex flex-col gap-[var(--space-xs)] list-none p-0 m-0">
            {NAV_ITEMS.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={() => setMenuOpen(false)}
                  className={`block py-[var(--space-xs)] text-base no-underline ${
                    pathname === item.href ? 'font-semibold text-[var(--color-accent)]' : 'text-[var(--color-ink)]'
                  }`}
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
          <div className="mt-[var(--space-sm)] pt-[var(--space-sm)] border-t border-[var(--color-rule)] flex flex-wrap items-center gap-[var(--space-sm)]">
            {userLabel ? (
              <>
                <span className="text-sm text-[var(--color-ink-2)] min-w-0 break-all">{userLabel}</span>
                <button type="button" disabled={signingOut} aria-busy={signingOut} onClick={handleSignOut} className="btn-quiet min-h-11 px-[var(--space-md)] text-sm shrink-0">
                  {signingOut ? 'Signing out…' : 'Sign out'}
                </button>
              </>
            ) : (
              <>
                <Link href="/login" onClick={() => setMenuOpen(false)} className="btn-quiet min-h-11 px-[var(--space-md)] text-sm">
                  Log in
                </Link>
                <Link href="/signup" onClick={() => setMenuOpen(false)} className="btn-quiet min-h-11 px-[var(--space-md)] text-sm">
                  Sign up
                </Link>
              </>
            )}
          </div>
          {signOutError && (
            <p role="alert" className="mt-[var(--space-xs)] text-sm font-semibold text-[var(--color-error)]">
              {signOutError}
            </p>
          )}
        </nav>
      )}
      {signOutError && !menuOpen && (
        <div className="border-t border-[var(--color-error)] bg-[var(--color-error-soft)] py-[var(--space-xs)]">
          <p role="alert" className="container-ledger text-sm font-semibold text-[var(--color-error)]">
            {signOutError}
          </p>
        </div>
      )}
    </header>
  );
}
