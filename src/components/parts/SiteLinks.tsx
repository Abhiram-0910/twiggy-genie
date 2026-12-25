import Link from 'next/link';
import { useWords } from '@/components/lib/use-language';

const PAGES = [['/docs', 'Docs'], ['/safety', 'Safety'], ['/privacy', 'Privacy'], ['/terms', 'Terms']] as const;
/** The way from the app to the pages about it. */
export function SiteLinks() {
  const t = useWords();
  return <nav className="site-links" aria-label={t('About Twiggy Genie')}>{PAGES.map(([href, name]) => <Link key={href} href={href}>{t(name)}</Link>)}</nav>;
}
