'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { GenieMark } from '@/components/parts/Genie';

const PAGES = [
  { href: '/how-it-works', name: 'How it works' },
  { href: '/assistants', name: 'For assistants' },
  { href: '/docs', name: 'Docs' },
  { href: '/login', name: 'Log in' },
];

export function SiteHeader() {
  const here = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuBtnRef = useRef<HTMLButtonElement>(null);
  const firstLinkRef = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    firstLinkRef.current?.focus();
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        setMenuOpen(false);
        menuBtnRef.current?.focus();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [menuOpen]);

  return (
    <header className="site-head">
      <div className="site-wrap site-bar">
        <Link className="home big" href="/" onClick={() => setMenuOpen(false)}>
          <GenieMark />Twiggy
        </Link>
        <nav className="site-nav-desktop" aria-label="Site">
          <ul>
            {PAGES.map(({ href, name }) => (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={here === href || here.startsWith(`${href}/`) ? 'page' : undefined}
                >
                  {name}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="site-bar-actions">
          <Link className="btn firm" href="/order" onClick={() => setMenuOpen(false)}>Order</Link>
          <button
            ref={menuBtnRef}
            type="button"
            className="btn site-menu-btn"
            aria-expanded={menuOpen}
            aria-controls="site-mobile-menu"
            onClick={() => setMenuOpen((open) => !open)}
          >
            {menuOpen ? 'Close' : 'Menu'}
          </button>
        </div>
      </div>

      {menuOpen && (
        <nav id="site-mobile-menu" className="site-mobile-menu" aria-label="Mobile site menu">
          <ul className="site-wrap">
            {PAGES.map(({ href, name }, idx) => (
              <li key={href}>
                <Link
                  ref={idx === 0 ? firstLinkRef : undefined}
                  href={href}
                  aria-current={here === href || here.startsWith(`${href}/`) ? 'page' : undefined}
                  onClick={() => setMenuOpen(false)}
                >
                  {name}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </header>
  );
}
