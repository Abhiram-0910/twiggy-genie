import Link from 'next/link';
import { ALLERGENS, CITIES, DIETS } from '@/contract';
import { GuestStartButton } from '@/components/GuestStartButton';

const PROOF_STAGES = [
  { step: '1', name: 'Diet', detail: 'Veg, Jain, eggetarian, or non-veg checked in code.' },
  { step: '2', name: 'Allergens', detail: 'Seven labelled allergens blocked; others flagged.' },
  { step: '3', name: 'Kitchen open', detail: 'Closed kitchens take no items or orders.' },
  { step: '4', name: 'Rupee cap', detail: 'Named limit enforced; over ₹2,000 asks twice.' },
  { step: '5', name: 'Arrival ETA', detail: 'Prep time plus distance to your delivery point.' },
];

export default function HomePage() {
  return (
    <div>
      <section className="container-ledger min-h-[calc(88dvh-4rem)] flex items-center py-[var(--space-2xl)]">
        <div className="w-full grid grid-cols-1 items-center gap-[var(--space-xl)] lg:grid-cols-12">
          <div className="lg:col-span-6">
            <h1 className="text-[clamp(2.25rem,4.5vw,3.75rem)] leading-[1.06] tracking-[-0.025em]">
              Order food with proof before yes.
            </h1>
            <p className="mt-[var(--space-md)] max-w-[40ch] text-lg text-[var(--color-ink-2)]">
              Every diet, allergy, and rupee limit checked before you say yes.
            </p>
            <div className="mt-[var(--space-lg)] flex flex-col items-start gap-[var(--space-md)]">
              <GuestStartButton />
              <div className="flex flex-wrap items-center gap-[var(--space-md)] text-sm">
                <Link href="/login" className="font-semibold text-[var(--color-ink)] underline underline-offset-4">
                  Log in
                </Link>
                <Link href="/signup" className="font-semibold text-[var(--color-ink-2)] underline underline-offset-4">
                  Create an account
                </Link>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6">
            <figure
              aria-label="Diagram of the five code checks verified before placing an order"
              className="ledger-card p-[var(--space-lg)] m-0"
            >
              <figcaption className="border-b border-[var(--color-rule)] pb-[var(--space-sm)] font-semibold text-base text-[var(--color-ink)]">
                Five checks on every receipt
              </figcaption>
              <ol className="mt-[var(--space-sm)] divide-y divide-[var(--color-rule)] list-none p-0 m-0">
                {PROOF_STAGES.map((stage) => (
                  <li key={stage.step} className="flex items-baseline gap-[var(--space-sm)] py-[var(--space-xs)]">
                    <span className="mono-id text-sm font-semibold text-[var(--color-accent)]">
                      0{stage.step}
                    </span>
                    <div className="min-w-0">
                      <span className="font-semibold text-sm text-[var(--color-ink)]">{stage.name}: </span>
                      <span className="text-sm text-[var(--color-ink-2)]">{stage.detail}</span>
                    </div>
                  </li>
                ))}
              </ol>
              <div className="mt-[var(--space-md)] rounded-[var(--radius-sm)] bg-[var(--color-warn-soft)] p-[var(--space-sm)] text-sm text-[var(--color-ink)]">
                <strong className="font-semibold text-[var(--color-warn)]">Not known by data:</strong>{' '}
                delivery fees are absent, and unlabelled allergies stay flagged.
              </div>
            </figure>
          </div>
        </div>
      </section>

      <section className="bg-[var(--color-paper-2)] py-[var(--space-3xl)]">
        <div className="container-ledger">
          <h2 className="text-[clamp(2rem,3.4vw,2.75rem)] leading-[1.1] tracking-[-0.02em]">
            What the kitchen rules cover
          </h2>
          <dl className="mt-[var(--space-lg)] grid grid-cols-1 gap-[var(--space-xl)] md:grid-cols-3 border-t border-[var(--color-rule)] pt-[var(--space-lg)]">
            <div>
              <dt className="font-semibold text-base text-[var(--color-ink)]">Six Indian cities</dt>
              <dd className="mt-[var(--space-xs)] text-base text-[var(--color-ink-2)]">
                {CITIES.join(', ')}. One restaurant per cart; cross-city orders are refused.
              </dd>
            </div>
            <div>
              <dt className="font-semibold text-base text-[var(--color-ink)]">Four diet profiles</dt>
              <dd className="mt-[var(--space-xs)] text-base text-[var(--color-ink-2)]">
                {DIETS.join(', ')}. Diet and allergen rules stay active in every search and cart check.
              </dd>
            </div>
            <div>
              <dt className="font-semibold text-base text-[var(--color-ink)]">Seven labelled allergens</dt>
              <dd className="mt-[var(--space-xs)] text-base text-[var(--color-ink-2)]">
                {ALLERGENS.map((a) => a.replace('_', ' ')).join(', ')}. Anything else stays listed as not labelled.
              </dd>
            </div>
          </dl>
          <div className="mt-[var(--space-xl)] flex flex-wrap items-center gap-[var(--space-md)] border-t border-[var(--color-rule)] pt-[var(--space-lg)]">
            <p className="text-base text-[var(--color-ink-2)]">
              Save your address, budget, and MCP tokens across sessions:
            </p>
            <div className="flex flex-wrap gap-[var(--space-sm)]">
              <Link href="/signup" className="btn-quiet">Sign up</Link>
              <Link href="/login" className="btn-quiet">Log in</Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
