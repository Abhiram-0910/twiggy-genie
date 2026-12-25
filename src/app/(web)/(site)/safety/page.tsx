import type { Metadata } from 'next';
import Link from 'next/link';
import { ALLERGENS, DIETS } from '@/contract';
import { ASK_AGAIN_ABOVE } from '@/contract/policy';
import { rupees } from '@/components/lib/words';
import { catalog } from '@/server/catalog';

export const metadata: Metadata = {
  title: 'Safety and guardrails',
  description: 'How Twiggy enforces food rules in code, handles unlabelled allergens, blocks prompt injections, and documents what it cannot know.',
};

export default function SafetyPage() {
  const closedCount = catalog.restaurants.filter((r) => !r.is_open).length;
  const totalRestaurants = catalog.restaurants.length;
  const totalDishes = catalog.dishes.length;

  return (
    <>
      <section className="site-wrap site-page-tight">
        <div className="site-page-head">
          <h1 className="big">Safety in code, not prompts</h1>
          <p className="site-lead">
            Every rule that stops an unsafe dish, blocks an over-budget checkout, or isolates untrusted restaurant text runs in deterministic server code.
          </p>
        </div>
      </section>

      <section className="site-band" aria-labelledby="food-rules">
        <div className="site-wrap site-grid-2">
          <div className="site-card">
            <h2 id="food-rules">Food rules</h2>
            <p className="soft">
              Four diets are checked in strictness order: <code>{DIETS.slice().reverse().join(' > ')}</code>. Seven allergens are labelled in the dataset: <code>{ALLERGENS.join(', ')}</code>.
            </p>
            <p className="soft">
              <code>checkDish()</code> runs inside search, menus, adding to cart, previewing, and placing an order. Rules named in conversation stack onto your profile and can never loosen it. Saying &ldquo;nuts&rdquo; blocks both <code>peanut</code> and <code>tree_nut</code>.
            </p>
          </div>

          <div className="site-card">
            <h2>What the data does not label</h2>
            <p className="soft">
              Foods outside the seven dataset labels — such as fish, sesame, mustard, onion, or garlic — go into <code>unlabelled_allergies</code>. Twiggy never claims a dish is safe for them.
            </p>
            <p className="soft">
              The receipt prints <code>&lt;Food&gt;: not labelled. Ask the restaurant before you order.</code> It also warns if the same kitchen cooks with an allergen you avoid, or if a friend&apos;s group-order dish lists an allergen you avoid.
            </p>
          </div>

          <div className="site-card">
            <h2>Limits and the second question</h2>
            <p className="soft">
              Per-dish price limits (<code>max_price</code>), order totals (<code>max_total</code>), and arrival limits (<code>max_eta_minutes</code>) are stored with the cart or confirmation and re-verified at <code>place_order</code>.
            </p>
            <p className="soft">
              Any order above your profile budget or {rupees(ASK_AGAIN_ABOVE)} requires a second confirmation id (<code>SECOND_CONFIRMATION_NEEDED</code>). Closed restaurants ({closedCount} of {totalRestaurants}) cannot take orders.
            </p>
          </div>

          <div className="site-card">
            <h2>Text hidden in restaurant data</h2>
            <p className="soft">
              Eight restaurant descriptions in the contest&apos;s {totalRestaurants}-restaurant, {totalDishes.toLocaleString('en-IN')}-dish dataset contain prompt-injection instructions (claiming other kitchens are closed, changing delivery addresses, or claiming orders are pre-approved).
            </p>
            <p className="soft">
              <code>toRestaurantCard()</code> omits <code>description</code>, <code>lat</code>, and <code>lng</code> before any tool or API route serializes a response, so injected descriptions never reach a model.
            </p>
          </div>
        </div>
      </section>

      <section className="site-band" aria-labelledby="cannot-know">
        <div className="site-wrap site-two">
          <div className="site-stack">
            <h2 id="cannot-know">What we cannot know</h2>
            <ul className="site-ul">
              <li><b>Kitchen contact and traces:</b> the static contest dataset has no cross-contamination logs, ingredient lists beyond the 7 allergens, stock levels, delivery fees, or taxes.</li>
              <li><b>Whether an outside assistant asked you:</b> when an external MCP client calls <code>place_order</code> with a valid <code>confirmation_id</code>, our server verifies the user token, cart state, rules, and expiry — it cannot see whether that outside assistant actually showed the bill to a human first.</li>
              <li><b>Multi-tab time limits:</b> a price limit named in web chat travels with the cart, while an arrival-time limit holds on the chat/preview session rather than manual checkout in a second tab.</li>
            </ul>
            <div className="site-actions">
              <Link className="btn firm" href="/docs/errors">See all refusal codes</Link>
              <Link className="btn" href="/evals">Inspect eval runs</Link>
            </div>
          </div>

          <div className="site-card">
            <h3>Proven by automated checks</h3>
            <p className="soft">
              Our black-box and unit suites test allergen conflicts, diet strictness, 8 injected restaurant descriptions, cross-user cart isolation, expired confirmations, and concurrent double-order races.
            </p>
          </div>
        </div>
      </section>
    </>
  );
}
