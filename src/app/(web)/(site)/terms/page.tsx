import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Terms',
  description: 'Plain terms for Twiggy Genie: demonstration only, 18 or older, no real orders or payments.',
};

export default function TermsPage() {
  return (
    <section className="site-wrap site-page">
      <div className="site-page-head">
        <h1 className="big">Terms</h1>
        <p className="site-lead">
          Plain rules for using this demonstration.
        </p>
      </div>

      <div className="site-prose">
        <ul>
          <li><b>Demonstration only:</b> Twiggy Genie is built by Abhiram for India AI Open to demonstrate MCP tooling, guardrails, and conversational ordering.</li>
          <li><b>18 or older:</b> You must be at least 18 years old to use this service.</li>
          <li><b>No real food or money:</b> Placing an order records a simulated receipt in the demo database and runs a 4-minute status timer. Nothing is cooked, dispatched, or charged.</li>
          <li><b>No dietary warranty:</b> Restaurant names, dishes, prices, and allergen tags come from a static contest dataset. Do not use this app to make real medical or allergy decisions.</li>
          <li><b>No sensitive data:</b> Guest sessions and shared demo accounts are for testing. Do not enter real addresses you want kept private, real payment details, or passwords you use elsewhere.</li>
        </ul>
        <div className="site-actions">
          <Link className="btn" href="/privacy">Read Privacy</Link>
          <Link className="btn" href="/about">About Twiggy</Link>
        </div>
      </div>
    </section>
  );
}
