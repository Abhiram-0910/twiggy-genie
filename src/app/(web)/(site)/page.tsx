import Link from 'next/link';
import { HomeWishBox } from '@/components/site/HomeWishBox';
import { wishLink } from '@/components/lib/wish';
import { rupees } from '@/components/lib/words';
import { FoodMark } from '@/components/parts/FoodMark';
import { Tick } from '@/components/parts/Icon';
import { EXAMPLE_WISH, getHomeData } from '@/content/site/home';

export default function HomePage() {
  const { counts, search, receipt, languages } = getHomeData();
  const topDish = receipt.items[0]!;

  return (
    <>
      <section className="site-wrap site-hero">
        <div className="site-hero-copy">
          <h1 className="big">Say what you want to eat. See the bill. Then say yes.</h1>
          <p className="site-lead">
            Twiggy checks every dish in code against your diet, allergies, budget, and arrival time across {counts.restaurants} restaurants in {counts.cities} Indian cities, in web chat or any MCP assistant.
          </p>
        </div>
        <HomeWishBox />
      </section>

      <section className="site-band" aria-labelledby="five-checks">
        <div className="site-wrap site-two">
          <div>
            <div className="site-band-head">
              <h2 id="five-checks">Five checks on a real bill</h2>
              <p className="soft">
                For a vegetarian user in {receipt.restaurant.city} with a peanut allergy asking for spicy food under ₹300 within 30 minutes, code narrows {counts.dishes.toLocaleString('en-IN')} dishes down step by step before anything reaches a cart.
              </p>
            </div>
            <ol className="funnel">
              {search.counts.map((step) => (
                <li key={step.rule}>
                  <span>{step.says}</span>
                  <strong>{step.dishes_left}</strong>
                </li>
              ))}
            </ol>
          </div>

          <div className="paper site-bill" aria-label="Real preview receipt from the dataset">
            <div className="site-bill-head">
              <h3>{receipt.restaurant.name}</h3>
              <span className="soft">About {receipt.delivery.eta_minutes} min ({receipt.delivery.prep_minutes} min prep + {receipt.delivery.travel_minutes} min travel)</span>
            </div>
            <div className="site-bill-line">
              <div>
                <b><FoodMark type={topDish.veg_type} />{topDish.quantity} × {topDish.name}</b>
                <p className="soft">{receipt.restaurant.city} · {receipt.restaurant.cuisine} · spice {topDish.spice_level}/5</p>
              </div>
              <b>{rupees(topDish.line_total)}</b>
            </div>
            <div className="site-bill-total">
              <span className="soft">Total, dishes only</span>
              <strong className="big">{rupees(receipt.total)}</strong>
            </div>
            <ul className="site-checks">
              {receipt.checks.map((check) => (
                <li key={check.rule}>
                  <Tick on={check.passed} hot={!check.passed} />
                  <span>{check.says}</span>
                </li>
              ))}
            </ul>
            <div className="site-bill-note">
              {receipt.not_known.map((note) => (
                <p key={note} className="soft">{note}</p>
              ))}
            </div>
            <div className="site-bill-actions">
              <Link className="btn firm" href={wishLink(EXAMPLE_WISH)}>Try this wish in /order</Link>
              <Link className="btn bare" href="/how-it-works">How the yes lock works</Link>
            </div>
          </div>
        </div>
      </section>

      <section className="site-band" aria-labelledby="assistants-section">
        <div className="site-wrap">
          <div className="site-band-head">
            <h2 id="assistants-section">Use it from your assistant</h2>
            <p className="soft">
              Genie is a client of Twiggy&apos;s own <code>/mcp</code> endpoint. External assistants connect over Streamable HTTP with a bearer token and run the same {counts.tools} tools through the same server checks.
            </p>
          </div>
          <div className="site-grid-3">
            <div className="site-card">
              <h3>One bearer token per user</h3>
              <p className="soft">Your token binds every tool call to your city, diet, allergies, budget, and cart. Tokens are stored as SHA-256 hashes.</p>
            </div>
            <div className="site-card">
              <h3>Descriptions stay out</h3>
              <p className="soft">Restaurant descriptions in the dataset carry hidden instructions. Our schemas drop descriptions before any tool returns.</p>
            </div>
            <div className="site-card">
              <h3>Yes tied to the bill</h3>
              <p className="soft"><code>place_order</code> accepts only a {counts.confirmationMinutes}-minute confirmation id from <code>preview_order</code>, and asks again above your budget or {rupees(counts.askAgainAbove)}.</p>
            </div>
          </div>
          <div className="site-actions">
            <Link className="btn firm" href="/assistants">Connect an assistant</Link>
            <Link className="btn" href="/docs/tools">Read the {counts.tools} tool contracts</Link>
          </div>
        </div>
      </section>

      <section className="site-band" aria-labelledby="group-section">
        <div className="site-wrap site-two">
          <div className="site-band-head">
            <h2 id="group-section">Group orders with everyone&apos;s own rules</h2>
            <p className="soft">
              Start a cart, copy a link that keeps its secret in the <code>#</code> fragment, and invite up to {counts.maxFriends} friends for {counts.groupHours} hours. Friends join without an account, pick from the same kitchen under their own diet and allergies, and only the host sees the combined bill and places the order.
            </p>
            <div className="site-actions">
              <Link className="btn firm" href="/group">Start a group order</Link>
              <Link className="btn" href="/docs/group-orders">How group rules work</Link>
            </div>
          </div>
          <div className="site-card">
            <h3>What stays safe when friends join</h3>
            <p className="soft">A vegetarian host does not block a friend&apos;s chicken dish, and a peanut-allergic friend is still protected even if the host eats peanuts. If any friend changes a dish, the host&apos;s open confirmation id expires right away.</p>
            <p className="soft">Friends&apos; names and unlabelled allergies are shown to the host on the bill and never sent to an AI model.</p>
          </div>
        </div>
      </section>

      <section className="site-band" aria-labelledby="languages-section">
        <div className="site-wrap">
          <div className="site-band-head">
            <h2 id="languages-section">Four languages, one set of rules</h2>
            <p className="soft">
              Write in English, Hinglish, Hindi, or Telugu. Code reads food bans, limits, and confirmations in all four languages, while the receipt keeps dish names and figures in English so nothing gets lost in translation.
            </p>
          </div>
          <div className="site-grid-2">
            {languages.map((lang) => (
              <div key={lang.name} className="site-card">
                <h3>{lang.name}</h3>
                <p className="site-quote">{lang.ask}</p>
                <p className="site-reply">{lang.reply}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
