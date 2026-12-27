import type { Metadata } from 'next';
import Link from 'next/link';
import { ASK_AGAIN_ABOVE, CONFIRMATION_MINUTES, STATUS_SECONDS } from '@/contract/policy';
import { rupees } from '@/components/lib/words';

export const metadata: Metadata = {
  title: 'How it works',
  description: 'From a natural-language wish to a delivered order, and why the confirmation id is tied to one exact cart.',
};

export default function HowItWorksPage() {
  const steps = [
    {
      title: '1. Read rules from the wish',
      body: 'Before a model runs, code checks the message in English, Hinglish, Hindi, or Telugu for diets, foods to avoid, per-dish or whole-order price caps, and arrival-time limits. When a rule is unclear or a wish names no food, code asks one clarifying question.',
    },
    {
      title: '2. Search and pick through /mcp',
      body: 'Genie calls the same 9 MCP tools on /mcp that external assistants use. Tool wrappers tighten rules when a model omits them, drop unrequested cuisines, and keep user-requested quantities intact.',
    },
    {
      title: '3. Build the receipt in code',
      body: 'preview_order computes prices, straight-line delivery ETA, 5 checks (diet, allergens, open status, total, arrival time), and not_known warnings purely in TypeScript. No AI model writes any field of a receipt.',
    },
    {
      title: '4. Bind yes to one exact cart',
      body: `preview_order hashes (SHA-256) the cart version, sorted items, unit prices, profile rules, and coordinates, storing only the hash of the ${CONFIRMATION_MINUTES}-minute confirmation_id. In web chat, only a tap on the yes button, a plain typed yes right after the bill, or a spoken answer that passes the voice rule triggers place_order.`,
    },
    {
      title: '5. Double-check above budget',
      body: `If the total exceeds your saved budget or ${rupees(ASK_AGAIN_ABOVE)}, the first place_order call stops, consumes the stage-1 id, and returns SECOND_CONFIRMATION_NEEDED with a stage-2 id. Only confirming that second id places the order.`,
    },
    {
      title: '6. Track the simulated kitchen',
      body: `place_order locks the cart row in a database transaction, repeats every rule check, writes the order with a unique confirmation_hash, and clears the cart. Status progresses by clock: Accepted at ${STATUS_SECONDS.accepted}s, Preparing at ${STATUS_SECONDS.preparing}s, Out for delivery at ${STATUS_SECONDS.driving}s, Delivered at ${STATUS_SECONDS.delivered}s.`,
    },
  ];

  return (
    <>
      <section className="site-wrap site-page-tight">
        <div className="site-page-head">
          <h1 className="big">How Twiggy works</h1>
          <p className="site-lead">
            A model reads your wish and picks a dish. Plain TypeScript code enforces every dietary rule, computes the bill, and ties your yes to that exact cart.
          </p>
        </div>
      </section>

      <section className="site-band" aria-labelledby="flow-steps">
        <div className="site-wrap">
          <div className="site-band-head">
            <h2 id="flow-steps">From wish to delivered order</h2>
          </div>
          <div className="site-grid-3">
            {steps.map((step) => (
              <div key={step.title} className="site-card">
                <h3>{step.title}</h3>
                <p className="soft">{step.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="site-band" aria-labelledby="yes-lock">
        <div className="site-wrap site-two">
          <div className="site-stack">
            <h2 id="yes-lock">Why yes is tied to one exact cart</h2>
            <p className="soft">
              A confirmation id is not a generic approval. Its fingerprint hashes five things together: <code>cart.version</code>, sorted <code>dish_id</code> / quantity / price tuples, your profile diet and allergens (plus any stricter rules named in chat), your budget, and your delivery coordinates.
            </p>
            <ul className="site-ul">
              <li><b>Edit or profile save:</b> increments <code>cart.version</code>. Even if you undo an edit back to the same dish, the old confirmation id fails with <code>CART_CHANGED</code>.</li>
              <li><b>Concurrent clicks:</b> <code>place_order</code> locks the cart row in a database transaction and writes <code>order.confirmation_hash</code> with a unique index. Replaying the same successful <code>confirmation_id</code> returns <code>CONFIRMATION_USED</code> with the existing order id; a different id from the same old cart fails with <code>CART_CHANGED</code>, never a second order.</li>
              <li><b>Voice confirmation rule:</b> &ldquo;place the order&rdquo;, spoken in English, Hindi, Telugu or Hinglish, orders the unchanged bill on your screen when no other question is open, with the live voice and with the browser microphone. A bare spoken &ldquo;yes&rdquo; orders only in live voice, within 20 seconds after the bill was read right to its end: the transcript of code&apos;s sentence must hold every dish with its quantity (plus total dish count from 3 dishes up), total, and closing question. Otherwise Genie asks once more. Above your budget or ₹2,000 a second question comes, and only &ldquo;place the order&rdquo; answers it by voice. After another question in between, Genie reads only the closing question again (dish, quantity and total, or from 3 dishes up the dish count and total), and that is enough while the bill is unchanged. After a misread bill only a tap on screen orders. The server verifies the browser&apos;s report and transcript, not loudspeaker audio or speaker identity.</li>
            </ul>
            <div className="site-actions">
              <Link className="btn firm" href="/order">Try it in /order</Link>
              <Link className="btn" href="/safety">Read safety guarantees</Link>
            </div>
          </div>

          <div className="site-card">
            <h3>Order status simulator</h3>
            <p className="soft">Order progress is computed from <code>placed_at</code> and streamed over Server-Sent Events (<code>GET /api/orders/&#123;id&#125;/stream</code>).</p>
            <div className="docs-table-wrap" tabIndex={0} role="region" aria-label="Order status stages">
              <table className="site-table">
                <thead>
                  <tr><th scope="col">Stage</th><th scope="col">When</th><th scope="col">Cancel?</th></tr>
                </thead>
                <tbody>
                  <tr><td><code>PLACED</code></td><td>0 to {STATUS_SECONDS.accepted - 1}s</td><td>yes</td></tr>
                  <tr><td><code>ACCEPTED</code></td><td>{STATUS_SECONDS.accepted} to {STATUS_SECONDS.preparing - 1}s</td><td>yes</td></tr>
                  <tr><td><code>PREPARING</code></td><td>{STATUS_SECONDS.preparing} to {STATUS_SECONDS.driving - 1}s</td><td>no</td></tr>
                  <tr><td><code>OUT_FOR_<wbr />DELIVERY</code></td><td>{STATUS_SECONDS.driving} to {STATUS_SECONDS.delivered - 1}s</td><td>no</td></tr>
                  <tr><td><code>DELIVERED</code></td><td>{STATUS_SECONDS.delivered}s+</td><td>no</td></tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
