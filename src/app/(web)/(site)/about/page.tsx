import type { Metadata } from 'next';
import Link from 'next/link';
import { CITIES } from '@/contract';
import { ISSUES_URL, REPO_URL } from '@/content/site/docs';
import { catalog } from '@/server/catalog';

export const metadata: Metadata = {
  title: 'About',
  description: 'About Twiggy Genie: built by Abhiram for India AI Open using the contest dataset.',
};

export default function AboutPage() {
  return (
    <section className="site-wrap site-page">
      <div className="site-page-head">
        <h1 className="big">About Twiggy</h1>
        <p className="site-lead">
          Twiggy is built by one person, Abhiram, for India AI Open. Restaurants and dishes come from the contest&apos;s dataset ({catalog.restaurants.length} restaurants and {catalog.dishes.length.toLocaleString('en-IN')} dishes across {CITIES.length} cities). No real food is delivered and no money is taken.
        </p>
      </div>

      <div className="site-grid-2">
        <div className="site-card">
          <h2>What is real in this demo</h2>
          <ul className="site-ul">
            <li>Authentication, per-user carts, and SHA-256 hashed MCP bearer tokens.</li>
            <li>Server-side dietary, allergen, budget, ETA, and prompt-injection guards.</li>
            <li>Transacted checkout tying each confirmation id to one exact cart fingerprint.</li>
            <li>Live SSE order status streams and stored agent eval reports.</li>
          </ul>
        </div>

        <div className="site-card">
          <h2>What is simulated</h2>
          <ul className="site-ul">
            <li>Restaurant kitchens, prices, availability flags (<code>is_open</code>), opening hours, and the 7 allergen labels come from static contest JSON (there are no stock counts).</li>
            <li>Delivery ETA uses straight-line distance at 25 km/h with a 1.3x multiplier.</li>
            <li>Order status advances on a fast-forward 4-minute clock (Placed to Delivered).</li>
            <li>No delivery fees, taxes, payments, or courier dispatch exist in this build.</li>
          </ul>
        </div>
      </div>

      <div className="site-prose">
        <p>
          The source code is public: <a href={REPO_URL} target="_blank" rel="noreferrer">{REPO_URL}<span className="vh"> (opens in new tab)</span></a>. Questions and bug reports: <a href={ISSUES_URL} target="_blank" rel="noreferrer">GitHub issues<span className="vh"> (opens in new tab)</span></a>.
        </p>
      </div>

      <div className="site-actions">
        <Link className="btn firm" href="/order">Try ordering in /order</Link>
        <Link className="btn" href="/problems">What goes wrong with delivery</Link>
        <Link className="btn" href="/assistants">Connect an MCP client</Link>
        <Link className="btn" href="/licence">Licence</Link>
        <Link className="btn" href="/privacy">Privacy</Link>
      </div>
    </section>
  );
}
