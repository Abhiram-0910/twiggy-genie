import Link from 'next/link';

const GROUPS = [
  {
    title: 'Product',
    links: [
      { href: '/order', label: 'Order with Genie' },
      { href: '/browse', label: 'Browse kitchens' },
      { href: '/group', label: 'Group order' },
      { href: '/how-it-works', label: 'How it works' },
      { href: '/ranking', label: 'Ranking' },
      { href: '/safety', label: 'Safety' },
    ],
  },
  {
    title: 'Docs',
    links: [
      { href: '/docs', label: 'Quickstart' },
      { href: '/assistants', label: 'For assistants' },
      { href: '/docs/tools', label: 'MCP tools' },
      { href: '/docs/limits', label: 'Limits' },
      { href: '/docs/questions-and-problems', label: 'Questions & problems' },
    ],
  },
  {
    title: 'Company',
    links: [
      { href: '/about', label: 'About' },
      { href: '/problems', label: 'Delivery problems' },
      { href: '/evals', label: 'Evals' },
      { href: '/status', label: 'Status' },
      { href: '/changelog', label: 'Changelog' },
    ],
  },
  {
    title: 'Legal',
    links: [
      { href: '/privacy', label: 'Privacy' },
      { href: '/terms', label: 'Terms' },
      { href: '/licence', label: 'Licence' },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="site-foot">
      <div className="site-wrap site-foot-inner">
        <div className="site-foot-note">
          <p className="site-foot-brand big">Twiggy</p>
          <p className="soft">
            Built by one person, Abhiram, for India AI Open. Restaurants and dishes come from the contest&apos;s dataset. No real food is delivered and no money is taken.
          </p>
        </div>
        <nav className="site-foot-cols" aria-label="Footer">
          {GROUPS.map((group) => (
            <div key={group.title} className="site-foot-col">
              <h2>{group.title}</h2>
              <ul>
                {group.links.map(({ href, label }) => (
                  <li key={href}><Link href={href}>{label}</Link></li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </div>
    </footer>
  );
}
