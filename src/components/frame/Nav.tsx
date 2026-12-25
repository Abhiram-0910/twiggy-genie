'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { many } from '@/components/lib/words';
import { GenieMark } from '@/components/parts/Genie';
import { Icon, type IconName } from '@/components/parts/Icon';
import { useTheDesk } from './DeskProvider';

const PAGES: { href: string; icon: IconName; name: string }[] = [
  { href: '/order', icon: 'chat', name: 'Order' },
  { href: '/browse', icon: 'browse', name: 'Browse' },
  { href: '/group', icon: 'group', name: 'Group' },
  { href: '/orders', icon: 'bill', name: 'Orders' },
  { href: '/profile', icon: 'me', name: 'Profile' },
];

export function Nav({ open }: { open: boolean }) {
  const here = usePathname();
  const { identity, cart } = useTheDesk();
  const inCart = cart.cart?.item_count ?? 0;
  return (
    <nav className="nav" id="pages" aria-label="Pages" data-open={open}>
      <Link className="brand" href="/order" aria-label="Twiggy Genie, start"><GenieMark /><span className="big brand-name" aria-hidden="true">Twiggy<br />Genie</span></Link>
      {PAGES.map(({ href, icon, name }) => (
        <Link key={href} href={href} aria-current={here === href ? 'page' : undefined} aria-label={href === '/order' && inCart ? `${name}, ${many(inCart, 'dish', 'dishes')} in the cart` : name}><Icon name={icon} /><span>{name}</span>{href === '/order' && inCart > 0 && <i className="badge" aria-hidden="true">{inCart > 99 ? '99+' : inCart}</i>}</Link>
      ))}
      {identity.kind === 'user' && <Link className="who-is" href="/profile"><b>{identity.name || identity.email}</b><span>Your account</span></Link>}
      {(identity.kind === 'guest' || identity.kind === 'nobody') && (
        <Link className="who-is" href="/login" aria-current={here === '/login' ? 'page' : undefined}><b>Log in</b><span>{identity.kind === 'guest' ? 'You are a guest' : 'Or sign up'}</span></Link>
      )}
    </nav>
  );
}
