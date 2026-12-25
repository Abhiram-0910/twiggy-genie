import type { Metadata } from 'next';
import Link from 'next/link';
import {
  CHAT_MESSAGES_PER_DAY,
  TEST_TOKEN_WINDOW_MINUTES,
  TEST_TOKENS_PER_WINDOW,
} from '@/contract/policy';

export const metadata: Metadata = {
  title: 'Terms',
  description: 'Terms for Twiggy Genie: single-person demonstration, no real food or money, 18 or older, fair use, no uptime guarantee, version and date.',
};

export default function TermsPage() {
  return (
    <section className="site-wrap site-page">
      <div className="site-page-head">
        <h1 className="big">Terms</h1>
        <p className="site-lead">
          Version 2.0 · Effective 25 December 2026. Plain rules for using this demonstration.
        </p>
      </div>

      <div className="site-prose">
        <ul>
          <li><b>Demonstration by one person:</b> Twiggy Genie is built and run by one individual, Abhiram, for India AI Open to demonstrate MCP tooling, server-side food guardrails, and conversational ordering.</li>
          <li><b>No real food and no money:</b> Placing an order records a simulated receipt in the database and runs a 4-minute status timer. Nothing is cooked, delivered, or billed, and no payment method is accepted.</li>
          <li><b>18 or older:</b> You must be at least 18 years old to use this service (which also aligns with Google&apos;s Gemini API terms for the voice and fallback models).</li>
          <li><b>No dietary warranty:</b> Restaurant names, dishes, prices, and the 7 allergen tags come from a static contest dataset. Do not rely on this demo for real medical or allergy decisions.</li>
          <li><b>Fair use:</b> Do not automate floods against chat or auth endpoints, alter shared demo login accounts, or extract large volumes of requests. Code enforces {CHAT_MESSAGES_PER_DAY} web chat messages per user per 24 hours, {TEST_TOKENS_PER_WINDOW} test tokens per {TEST_TOKEN_WINDOW_MINUTES} minutes per IP, and 3 sign-in tries per 10 seconds.</li>
          <li><b>No promise of uptime:</b> The live site runs on free-tier hosting and database instances (which sleep after idle periods) and may pause, reset, or shut down after contest evaluation without notice.</li>
          <li><b>Do not share sensitive data:</b> Never enter real private addresses, payment numbers, or passwords reused on other websites.</li>
          <li><b>Changes and version:</b> Version 2.0, 25 December 2026 (prior Version 1.0, 25 December 2026). Source code and dataset rules are on <Link href="/licence">Licence</Link>.</li>
        </ul>

        <div className="site-actions">
          <Link className="btn" href="/privacy">Privacy</Link>
          <Link className="btn" href="/licence">Licence</Link>
          <Link className="btn" href="/about">About Twiggy</Link>
        </div>
      </div>
    </section>
  );
}
