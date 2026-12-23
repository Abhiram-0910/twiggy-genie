'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { GenieMark } from '@/components/parts/Genie';
import { Icon, type IconName } from '@/components/parts/Icon';
import { useTheDesk } from './DeskProvider';

const PAGES: { href: string; icon: IconName; name: string }[] = [
  { href: '/', icon: 'chat', name: 'Order' },
  { href: '/browse', icon: 'browse', name: 'Browse' },
  { href: '/group', icon: 'group', name: 'Group' },
  { href: '/orders', icon: 'bill', name: 'Orders' },
  { href: '/profile', icon: 'me', name: 'Profile' },
];

export function Nav({ open }: { open: boolean }) {
  const here = usePathname();
  const { identity } = useTheDesk();
  return (
    <nav className="nav" id="pages" aria-label="Pages" data-open={open}>
      <Link className="brand" href="/" aria-label="Twiggy Genie, start"><GenieMark /><span className="big brand-name" aria-hidden="true">Twiggy<br />Genie</span></Link>
      {PAGES.map(({ href, icon, name }) => (
        <Link key={href} href={href} aria-current={here === href ? 'page' : undefined} aria-label={name}><Icon name={icon} /><span>{name}</span></Link>
      ))}
      {identity.kind === 'user' && <Link className="who-is" href="/profile"><b>{identity.name || identity.email}</b><span>Your account</span></Link>}
      {(identity.kind === 'guest' || identity.kind === 'nobody') && (
        <Link className="who-is" href="/login" aria-current={here === '/login' ? 'page' : undefined}><b>Log in</b><span>{identity.kind === 'guest' ? 'You are a guest' : 'Or sign up'}</span></Link>
      )}
    </nav>
  );
}
