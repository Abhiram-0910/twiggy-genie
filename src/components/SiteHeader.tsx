'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';
import { authClient, clearGuestToken } from './lib/auth-client';
import { useHasGuest } from './lib/use-guest';

/** The chat page listens for this and starts an empty conversation. */
export const NEW_ORDER_EVENT = 'twiggy-new-order';

export function SiteHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const { data: session } = authClient.useSession();
  const hasGuest = useHasGuest();
  const [menuOpen, setMenuOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);
  const userName = session?.user?.name || session?.user?.email;
  const onHome = pathname === '/';
  const onChat = pathname === '/chat';

  async function handleSignOut() {
    setSigningOut(true);
    setSignOutError(null);
    try {
      if (session?.user) {
        const { error } = await authClient.signOut();
        if (error) {
          setSignOutError(error.message || 'Could not sign out. Try again.');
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

  const link = (href: string, label: string, extra = '') => (
    <Link
      href={href}
      aria-current={pathname === href ? 'page' : undefined}
      onClick={() => setMenuOpen(false)}
      className={`nav-link ${extra}`}
    >
      {label}
    </Link>
  );
  // A guest leaves on the profile page, so that the bar of the order stays short.
  const account = (extra = '') => (userName || (hasGuest && pathname === '/profile') ? (
    <button type="button" disabled={signingOut} aria-busy={signingOut} onClick={() => void handleSignOut()} className={`nav-link ${extra}`}>
      {signingOut ? 'Signing out…' : 'Sign out'}
    </button>
  ) : null);
  const known = Boolean(userName || hasGuest);

  return (
    <header className={`site-head ${onHome ? 'over' : 'band'}`}>
      <nav aria-label="Primary" className="site-nav wrap">
        <Link href="/" className="brand" aria-label="Twiggy Genie home">Twiggy Genie</Link>
        {userName && <span className="nav-who wide">{userName}</span>}
        {link('/group', 'Group order', 'wide')}
        {link('/orders', 'Orders', 'wide')}
        {known && link('/profile', 'Profile', 'wide')}
        {account('wide')}
        {!known && link('/login', 'Log in', onHome ? '' : 'wide')}
        {onChat && (
          <button type="button" className="nav-link" onClick={() => window.dispatchEvent(new Event(NEW_ORDER_EVENT))}>
            New order
          </button>
        )}
        {!onChat && !onHome && link('/chat', 'Order food', 'wide')}
        <button
          type="button"
          className="nav-burger"
          aria-label={menuOpen ? 'Close menu' : 'Open menu'}
          aria-expanded={menuOpen}
          aria-controls="mobile-nav"
          onClick={() => setMenuOpen((open) => !open)}
        >
          <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden="true">
            <path d={menuOpen ? 'M5 5l14 14M19 5L5 19' : 'M3 6h18M3 12h18M3 18h18'} />
          </svg>
        </button>
      </nav>

      {menuOpen && (
        <nav id="mobile-nav" aria-label="Mobile navigation" className="nav-sheet">
          {link('/chat', 'Order food')}
          {link('/group', 'Group order')}
          {link('/orders', 'Orders')}
          {known && link('/profile', 'Profile')}
          {!known && link('/login', 'Log in')}
          {!known && link('/signup', 'Sign up')}
          {userName && <span className="min-w-0 break-all pt-2 text-sm">Signed in as {userName}</span>}
          {account()}
        </nav>
      )}
      {signOutError && (
        <p role="alert" className="wrap pb-2 font-semibold text-[var(--color-error)]">{signOutError}</p>
      )}
    </header>
  );
}
