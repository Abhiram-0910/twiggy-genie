import type { Metadata } from 'next';
import Link from 'next/link';
import { ALLERGENS } from '@/contract';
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
            Recognized food rules, the seven dataset allergen labels, order limits, and stripped restaurant fields are checked in server code rather than left to a model prompt.
          </p>
          <div className="site-actions">
            <Link className="btn firm" href="/safety/try">Try to break it</Link>
          </div>
        </div>
      </section>

      <section className="site-band" aria-labelledby="food-rules">
        <div className="site-wrap site-grid-2">
          <div className="site-card">
            <h2 id="food-rules">Food rules</h2>
            <p className="soft">
              There are four diets. Non-veg allows every dish. Eggetarian allows vegetarian dishes and dishes with egg, no meat or fish. Veg allows vegetarian dishes only. Jain is the strictest: only vegetarian dishes that the dataset marks as Jain-friendly. When two diets are named, the stricter one counts. Seven allergens are labelled in the dataset: <code>{ALLERGENS.join(', ')}</code>.
            </p>
            <p className="soft">
              <code>checkDish()</code> enforces your saved profile and every rule recognized from chat or passed by a tool. Rules named in chat stack onto your profile and never loosen it. Saying &ldquo;nuts&rdquo; blocks both <code>peanut</code> and <code>tree_nut</code>. When code detects an allergen word or rupee amount it cannot place, it asks before an order can proceed.
            </p>
          </div>

          <div className="site-card">
            <h2>What the data does not label</h2>
            <p className="soft">
              Foods outside the seven dataset labels (such as fish, sesame, mustard, onion, or garlic) go into <code>unlabelled_allergies</code>. The code-generated receipt never marks a dish safe for them.
            </p>
            <p className="soft">
              The receipt prints <code>&lt;Food&gt;: not labelled. Ask the restaurant before you order.</code> It also warns if the same kitchen cooks with an allergen you avoid, or if a friend&apos;s group-order dish lists one. Surrounding chat replies are written by the AI model, so they are free text rather than server assertions.
            </p>
          </div>

          <div className="site-card">
            <h2>Limits and the second question</h2>
            <p className="soft">
              Per-dish price limits (<code>max_price</code>), order totals (<code>max_total</code>), and arrival limits (<code>max_eta_minutes</code>) are saved on the cart and confirmation and re-checked at <code>place_order</code>.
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
              <li><b>Kitchen contact and traces:</b> the static contest dataset has no cross-contamination logs, ingredient lists beyond the 7 allergens, stock counts, delivery fees, or taxes.</li>
              <li><b>Unusual phrasings not recognized in code:</b> if a user writes an allergy or budget in an unrecognized phrasing, enforcement depends on the model passing tool arguments or code flagging the unplaced term for clarification.</li>
              <li><b>Whether an outside assistant asked you:</b> when an external MCP client calls <code>place_order</code> with a valid <code>confirmation_id</code>, our server verifies the token, cart state, rules, and expiry; it cannot see whether that outside assistant showed the bill to a human first.</li>
              <li><b>What a spoken order cannot prove:</b> in live voice, the server cannot prove that the bill really played out of your speaker, who spoke into the microphone, or that a person intended to consent. It receives a transcript from Google&apos;s model sent by your browser (in a test of ten bills, the transcript repeated code&apos;s text almost letter for letter, showing what the model intended to say rather than loudspeaker output). So somebody else in the room can order the open bill by saying &ldquo;place the order&rdquo;. It orders only the unchanged bill on your screen, above your budget or ₹2,000 it must be said a second time, and you can cancel for 90 seconds. A bare &ldquo;yes&rdquo; counts only within 20 seconds after the bill was read right.</li>
            </ul>
            <div className="site-actions">
              <Link className="btn firm" href="/docs/errors">See all refusal codes</Link>
              <Link className="btn" href="/docs/voice">Read voice details</Link>
              <Link className="btn" href="/evals">Inspect eval runs</Link>
            </div>
          </div>

          <div className="site-card">
            <h3>Proven by automated checks</h3>
            <p className="soft">
              Our black-box and unit suites test allergen conflicts, diet strictness, 8 injected restaurant descriptions, cross-user cart isolation, expired confirmations, and concurrent double-order races.
            </p>
            <div className="site-actions">
              <Link className="btn firm" href="/safety/try">Run live attacks in browser</Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
