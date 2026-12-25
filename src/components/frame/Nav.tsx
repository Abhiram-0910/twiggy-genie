'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useWords } from '@/components/lib/use-language';
import type { Sentence } from '@/components/words';
import { GenieMark } from '@/components/parts/Genie';
import { Icon, type IconName } from '@/components/parts/Icon';
import { useTheDesk } from './DeskProvider';

const PAGES: { href: string; icon: IconName; name: Sentence }[] = [
  { href: '/order', icon: 'chat', name: 'Order' },
  { href: '/browse', icon: 'browse', name: 'Browse' },
  { href: '/group', icon: 'group', name: 'Group' },
  { href: '/orders', icon: 'bill', name: 'Orders' },
  { href: '/profile', icon: 'me', name: 'Profile' },
];

export function Nav({ open }: { open: boolean }) {
  const here = usePathname();
  const { identity, cart } = useTheDesk();
  const t = useWords();
  const inCart = cart.cart?.item_count ?? 0;
  return (
    <nav className="nav" id="pages" aria-label={t('Pages')} data-open={open}>
      <Link className="brand" href="/order" aria-label={t('Twiggy Genie, start')}><GenieMark /><span className="big brand-name" aria-hidden="true">Twiggy<br />Genie</span></Link>
      {PAGES.map(({ href, icon, name }) => (
        <Link key={href} href={href} aria-current={here === href ? 'page' : undefined} aria-label={href === '/order' && inCart ? t.count(inCart, '{page}, {count} dish in the cart', '{page}, {count} dishes in the cart', { page: t(name) }) : t(name)}><Icon name={icon} /><span>{t(name)}</span>{href === '/order' && inCart > 0 && <i className="badge" aria-hidden="true">{inCart > 99 ? '99+' : inCart}</i>}</Link>
      ))}
      {identity.kind === 'user' && <Link className="who-is" href="/profile"><b>{identity.name || identity.email}</b><span>{t('Your account')}</span></Link>}
      {(identity.kind === 'guest' || identity.kind === 'nobody') && (
        <Link className="who-is" href="/login" aria-current={here === '/login' ? 'page' : undefined}><b>{t('Log in')}</b><span>{t(identity.kind === 'guest' ? 'You are a guest' : 'Or sign up')}</span></Link>
      )}
    </nav>
  );
}
