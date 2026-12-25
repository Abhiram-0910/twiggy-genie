'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { GenieMark } from '@/components/parts/Genie';

const PAGES = [
  { href: '/how-it-works', name: 'How it works' },
  { href: '/safety', name: 'Safety' },
  { href: '/assistants', name: 'For assistants' },
  { href: '/docs', name: 'Docs' },
  { href: '/login', name: 'Log in' },
];

export function SiteHeader() {
  const here = usePathname();
  return (
    <header className="site-head">
      <div className="site-wrap site-bar">
        <Link className="home big" href="/"><GenieMark />Twiggy</Link>
        <nav aria-label="Site">
          <ul>
            <li><Link className="btn firm" href="/order">Order</Link></li>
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
      </div>
    </header>
  );
}
