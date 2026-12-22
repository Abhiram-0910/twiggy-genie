import Link from 'next/link';
import { ALLERGENS, CITIES, DIETS } from '@/contract';
import { GuestStartButton } from '@/components/GuestStartButton';

const PROOF_STAGES = [
  { step: '01', name: 'Diet', detail: 'Veg, Jain, eggetarian, or non-veg checked in code.' },
  { step: '02', name: 'Allergens', detail: 'Seven labelled allergens blocked; others flagged.' },
  { step: '03', name: 'Kitchen open', detail: 'Closed kitchens take no items or orders.' },
  { step: '04', name: 'Rupee cap', detail: 'Named limit enforced; over ₹2,000 asks twice.' },
  { step: '05', name: 'Arrival ETA', detail: 'Prep time plus distance to your delivery point.' },
];

export default function HomePage() {
  return (
    <div>
      <section className="container-ledger min-h-[calc(100svh-4rem)] flex items-center py-[var(--space-xl)]">
        <div className="w-full grid grid-cols-1 items-start gap-[var(--space-xl)] lg:grid-cols-12">
          <div className="lg:col-span-7 flex flex-col gap-[var(--space-md)]">
            <h1 className="text-[clamp(2.1rem,4.2vw,3.5rem)] leading-[1.06] tracking-[-0.03em] max-w-[18ch]">
              Order food with proof before yes.
            </h1>
            <p className="max-w-[44ch] text-lg text-[var(--color-ink-2)]">
              Every diet, allergy, and rupee limit checked on a bill before you say yes.
            </p>
            <GuestStartButton showPromptBox />
          </div>

          <div className="lg:col-span-5">
            <figure
              aria-label="Diagram of the five code checks verified before placing an order"
              className="bill-book p-[var(--space-lg)] m-0"
            >
              <figcaption className="flex items-baseline justify-between gap-[var(--space-sm)] border-b border-[var(--color-bill-rule)] pb-[var(--space-sm)]">
                <span className="font-display text-base font-bold text-[var(--color-ink)]">
                  Five checks on every bill
                </span>
                <span className="text-xs font-semibold text-[var(--color-accent)]">
                  Bill book check
                </span>
              </figcaption>
              <ol className="mt-[var(--space-sm)] divide-y divide-[var(--color-rule)] list-none p-0 m-0">
                {PROOF_STAGES.map((stage) => (
                  <li key={stage.step} className="flex items-baseline gap-[var(--space-sm)] py-[var(--space-xs)]">
                    <span className="mono-id shrink-0 whitespace-nowrap text-sm font-semibold text-[var(--color-accent)]">
                      {stage.step}
                    </span>
                    <div className="min-w-0">
                      <span className="font-semibold text-sm text-[var(--color-ink)]">{stage.name}: </span>
                      <span className="text-sm text-[var(--color-ink-2)]">{stage.detail}</span>
                    </div>
                  </li>
                ))}
              </ol>
              <div className="mt-[var(--space-md)] border-t border-dashed border-[var(--color-bill-rule)] pt-[var(--space-sm)] text-sm text-[var(--color-ink)]">
                <strong className="font-semibold text-[var(--color-warn)]">Not known by data:</strong>{' '}
                delivery fees are absent, and unlabelled allergies stay flagged.
              </div>
            </figure>
          </div>
        </div>
      </section>

      <section className="bg-[var(--color-paper-2)] py-[var(--space-3xl)]">
        <div className="container-ledger">
          <h2 className="text-[clamp(1.75rem,3vw,2.5rem)] leading-[1.1] tracking-[-0.02em]">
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
