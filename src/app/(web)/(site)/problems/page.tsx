import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'What goes wrong with food delivery',
  description: 'Documented food delivery problems with public sources, what Twiggy Genie builds in code to address them, and what this demo cannot solve.',
};

type ProblemItem = {
  id: string;
  problem: string;
  fact: string;
  sourceLabel: string;
  sourceUrl: string;
  year: string;
  built: string;
  cannotDo: string;
};

const PROBLEMS: ProblemItem[] = [
  {
    id: 'cancellations',
    problem: 'Cancellations and withheld refunds',
    fact: 'In May 2025, India’s consumer authority examined Swiggy and Zomato cancellation and refund policies after 10,590 complaints about Swiggy and 7,938 about Zomato on the National Consumer Helpline, where users reported losing most of the order value after restaurant acceptance. Separate companies have also added measures—for example, Swiggy opened a 24-hour food-safety helpline in September 2026.',
    sourceLabel: 'MediaNama',
    sourceUrl: 'https://www.medianama.com/2025/05/223-ccpa-probes-zomato-swiggy-cancellation-refund-policies/',
    year: '2025',
    built: 'Cancellation stays open at no cost through PLACED and ACCEPTED until cooking starts, with the server clock and bill checks visible before you confirm.',
    cannotDo: 'No real payments or bank refunds move in this demo, and once the simulated kitchen moves to PREPARING an order cannot be cancelled.',
  },
  {
    id: 'allergies-and-notes',
    problem: 'Wrong dishes, ignored cooking notes, and chatbot dead-ends',
    fact: 'In June 2022, India’s consumer ministry noted that 11% of Swiggy complaints in the prior 12 months involved wrong products and 11% involved unrefunded money. A 2023 public complaint also recorded a “without onion and garlic” note ignored, and a 2026 report described preset chatbot answers blocking customers from reaching a person.',
    sourceLabel: 'ThePrint',
    sourceUrl: 'https://theprint.in/economy/govt-gives-15-days-to-food-delivery-platforms-to-submit-better-consumer-grievance-redressal-plan/995222/',
    year: '2022',
    built: 'Diet rules and the 7 labelled allergens are blocked in TypeScript code before a dish enters the cart, unlabelled foods trigger an explicit warning, and refusals return fixed error codes.',
    cannotDo: 'The static dataset has no ingredient lists beyond the 7 allergens, no cross-contamination logs, and no live support team.',
  },
  {
    id: 'checkout-mismatches',
    problem: 'Checkout price, fee, and delivery-time surprises',
    fact: 'Higher menu prices in apps than in restaurants and checkout fees were raised in Parliament in December 2026, following earlier 2022 ministry notices on delivery-time and quantity mismatches.',
    sourceLabel: 'IndiaBlooms',
    sourceUrl: 'https://www.indiablooms.com/news/zomato-swiggy-looting-customers-at-checkout-restaurants-at-payout-raghav-chadha/details',
    year: '2026',
    built: 'The preview receipt locks dish prices, quantities, profile rules, and ETA (split into prep and travel time) behind a SHA-256 fingerprint and single-use confirmation id, with zero added fees.',
    cannotDo: 'The dataset contains no dine-in prices, taxes, or delivery fees, and ETA uses straight-line distance (1.3x at 25 km/h) rather than road traffic.',
  },
  {
    id: 'ranking-and-names',
    problem: 'Opaque ranking and misleading kitchen names',
    fact: 'Notified in September 2026 (effective 1 January 2027), India’s amended e-commerce rules require marketplaces to publish main ranking parameters in descending order in plain language and mark sponsored listings.',
    sourceLabel: 'Legal500',
    sourceUrl: 'https://www.legal500.com/intelligence/india/consumer-protection/indias-e-commerce-rules-amended-key-compliance-changes-effective-january-2027',
    year: '2026',
    built: 'Search ranks deterministically by dataset rating, ETA, price, and dish id with no paid placement, and strips raw restaurant descriptions before any AI model sees them.',
    cannotDo: 'We do not claim legal compliance (that is a legal question), and the dataset lacks FSSAI licence numbers or street addresses to detect multiple brands at one kitchen.',
  },
  {
    id: 'accessibility',
    problem: 'Screen-reader barriers when ordering',
    fact: 'In April 2025, a disability rights organization moved the Delhi High Court alleging that major food and quick-commerce apps could not be used with screen readers; the court sought replies and the final outcome is not known to us.',
    sourceLabel: 'ThePrint',
    sourceUrl: 'https://theprint.in/judiciary/disability-rights-body-has-moved-delhi-hc-against-swiggy-zepto-what-is-their-case-what-court-said/2603850/',
    year: '2025',
    built: 'Keyboard navigation, semantic landmarks and roles, accessible form labels, and polite live-region announcements keep the ordering path operable without a mouse.',
    cannotDo: 'Automated keyboard and accessibility-tree checks are not a substitute for real screen-reader testing by blind users on mobile hardware.',
  },
  {
    id: 'assistant-ordering',
    problem: 'Ordering through external AI assistants',
    fact: 'In September 2026, a MediaNama hands-on test of assistant ordering reported that the assistant could not retrieve order history and asked which address to use.',
    sourceLabel: 'MediaNama',
    sourceUrl: 'https://www.medianama.com/2026/09/223-swiggy-money-mcp-agentic-payments/',
    year: '2026',
    built: 'External assistants use the exact same /mcp endpoint as web chat, keeping per-user saved city, address, rules, cart, preview confirmation, and order tracking in sync.',
    cannotDo: 'Our server cannot verify whether a third-party assistant displayed the receipt to a human before calling place_order with a valid confirmation id.',
  },
  {
    id: 'blame-and-history',
    problem: 'Kitchen ratings blamed for rider delays',
    fact: 'A Cuttack restaurant reported being penalised for a delivery rider’s mistake, while an August 2026 parliamentary reply recorded 3,632 helpline complaints for Swiggy and 5,328 for Zomato in 2024 (with neither in the top ten in 2025).',
    sourceLabel: 'Lok Sabha Annex (2026) & CurlyTales',
    sourceUrl: 'https://sansad.in/getFile/lsapps/loksabhaquestions/annex/188/AU4041_1jbDze.pdf',
    year: '2026',
    built: 'Orders record exact timestamps across PLACED, ACCEPTED, PREPARING, OUT_FOR_DELIVERY, and DELIVERED, separating kitchen prep minutes from travel minutes.',
    cannotDo: 'There are no real riders, live GPS feeds, or verified kitchen inspections in this simulated demo.',
  },
];

export default function ProblemsPage() {
  return (
    <>
      <section className="site-wrap site-page-tight">
        <div className="site-page-head">
          <h1 className="big">What goes wrong with food delivery, and what Twiggy does about it</h1>
          <p className="site-lead">
            Publicly reported failure modes in online food delivery, paired with what Twiggy Genie enforces in server code today and where a static dataset stops.
          </p>
          <div className="site-actions">
            <Link className="btn firm" href="/safety/try">Try to break the rules</Link>
            <Link className="btn" href="/safety">Safety in code</Link>
            <Link className="btn" href="/about">About this demo</Link>
          </div>
        </div>
      </section>

      <section className="site-band" aria-labelledby="problems-list">
        <div className="site-wrap site-stack">
          <h2 id="problems-list">Seven documented problems</h2>
          <div className="try-grid">
            {PROBLEMS.map((item) => (
              <article key={item.id} className="site-card" aria-labelledby={`prob-${item.id}`}>
                <h3 id={`prob-${item.id}`}>{item.problem}</h3>
                <p className="soft">
                  <b>Documented fact ({item.year}):</b> {item.fact}{' '}
                  <a href={item.sourceUrl} target="_blank" rel="noreferrer">
                    {item.sourceLabel} ({item.year})<span className="vh"> (opens in new tab)</span>
                  </a>
                </p>
                <p className="soft"><b>What we built:</b> {item.built}</p>
                <p className="soft"><b>What it cannot do:</b> {item.cannotDo}</p>
              </article>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
