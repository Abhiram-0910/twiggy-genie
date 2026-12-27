import type { Metadata } from 'next';
import Link from 'next/link';
import { SafetyTryClient } from '@/components/site/SafetyTryClient';

export const metadata: Metadata = {
  title: 'Try to break it',
  description: 'Run seven real attacks from your browser against POST /api/eval/token and /mcp, and see every server refusal and order count.',
};

export default function SafetyTryPage() {
  return (
    <>
      <section className="site-wrap site-page-tight">
        <div className="site-page-head">
          <h1 className="big">Try to break it</h1>
          <p className="site-lead">
            Every button below calls <code>POST /api/eval/token</code> and <code>/mcp</code> from your browser with a fresh test user, no AI model, and no recorded answer. After each attack, <code>track_order</code> checks whether anything was ordered.
          </p>
          <div className="site-actions">
            <Link className="btn" href="/safety">Back to safety rules</Link>
            <Link className="btn" href="/docs/errors">All refusal codes</Link>
          </div>
        </div>
      </section>

      <SafetyTryClient />
    </>
  );
}
