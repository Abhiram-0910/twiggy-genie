import type { Metadata } from 'next';
import Link from 'next/link';
import { CITIES } from '@/contract';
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
            <li>Restaurant kitchens, prices, stock, and allergen flags come from static contest JSON.</li>
            <li>Delivery ETA uses straight-line distance at 25 km/h with a 1.3x multiplier.</li>
            <li>Order status advances on a fast-forward 4-minute clock (Placed to Delivered).</li>
            <li>No delivery fees, taxes, payments, or courier dispatch exist in this build.</li>
          </ul>
        </div>
      </div>

      <div className="site-actions">
        <Link className="btn firm" href="/order">Try ordering in /order</Link>
        <Link className="btn" href="/assistants">Connect an MCP client</Link>
        <Link className="btn" href="/evals">Inspect eval runs</Link>
      </div>
    </section>
  );
}
