import type { SearchResult, SearchRule } from '@/contract';

const RULE_LABELS: Record<SearchRule, string> = {
  city: 'City',
  open: 'Open',
  diet: 'Diet',
  allergens: 'Allergens',
  veg_only: 'Veg only',
  query: 'Words',
  cuisine: 'Cuisine',
  spice: 'Spice',
  price: 'Price',
  rating: 'Rating',
  eta: 'Arrival',
};

type RuleCountRowProps = {
  counts: SearchResult['counts'];
  removedLastDishes: SearchResult['removed_last_dishes'];
};

export function RuleCountRow({ counts, removedLastDishes }: RuleCountRowProps) {
  if (counts.length === 0) return null;

  const startCount = Math.max(...counts.map((c) => c.dishes_left), 1);

  return (
    <section
      aria-label="Dishes remaining after each rule"
      className="ledger-well p-[var(--space-md)]"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-[var(--space-xs)] border-b border-[var(--color-rule)] pb-[var(--space-xs)]">
        <h2 className="font-sans text-base font-semibold text-[var(--color-ink)]">
          Dishes left after each rule
        </h2>
        {removedLastDishes && (
          <span className="text-sm font-semibold text-[var(--color-error)]">
            Zero left after: {RULE_LABELS[removedLastDishes]}
          </span>
        )}
      </div>

      <ol className="mt-[var(--space-sm)] flex flex-col gap-[var(--space-xs)] list-none p-0 m-0">
        {counts.map((step, index) => {
          const hitZero = step.dishes_left === 0;
          const pct = Math.max(0, Math.min(100, (step.dishes_left / startCount) * 100));
          const isFinal = index === counts.length - 1;

          return (
            <li
              key={step.rule}
              className="grid grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[9.5rem_minmax(0,1fr)_3.5rem] items-center gap-x-[var(--space-sm)] gap-y-[var(--space-3xs)]"
            >
              <div className="min-w-0">
                <span className="block text-sm font-semibold text-[var(--color-ink)]">
                  {RULE_LABELS[step.rule]}
                </span>
                <span className="block text-xs text-[var(--color-ink-2)] truncate" title={step.says}>
                  {step.says}
                </span>
              </div>

              <span
                className={`tabular text-right text-base font-semibold sm:order-3 ${
                  hitZero
                    ? 'text-[var(--color-error)]'
                    : isFinal
                      ? 'text-[var(--color-accent)]'
                      : 'text-[var(--color-ink)]'
                }`}
              >
                {step.dishes_left}
              </span>

              <div
                aria-hidden="true"
                className="col-span-2 sm:col-span-1 sm:order-2 h-2.5 w-full rounded-[var(--radius-sm)] bg-[var(--color-paper-3)] overflow-hidden"
              >
                {step.dishes_left > 0 && (
                  <div
                    className={`h-full rounded-[var(--radius-sm)] ${
                      isFinal ? 'bg-[var(--color-accent)]' : 'bg-[var(--color-ink-2)]'
                    }`}
                    style={{ width: `${Math.max(pct, 2)}%` }}
                  />
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
