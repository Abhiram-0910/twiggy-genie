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

  return (
    <section
      aria-label="Dishes remaining after each rule"
      className="border-t border-b border-[var(--color-rule)] py-[var(--space-md)]"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-[var(--space-xs)]">
        <h2 className="font-sans text-base font-semibold text-[var(--color-ink)]">
          Dishes left after each rule
        </h2>
        {removedLastDishes && (
          <span className="text-sm font-semibold text-[var(--color-error)]">
            Zero left after: {RULE_LABELS[removedLastDishes]}
          </span>
        )}
      </div>

      <ol className="mt-[var(--space-sm)] grid grid-cols-2 gap-[var(--space-xs)] sm:grid-cols-4 list-none p-0 m-0">
        {counts.map((step) => {
          const hitZero = step.dishes_left === 0;
          return (
            <li
              key={step.rule}
              className={`rounded-[var(--radius-sm)] p-[var(--space-sm)] ${
                hitZero
                  ? 'bg-[var(--color-error-soft)]'
                  : 'bg-[var(--color-paper-2)]'
              }`}
            >
              <span className="block text-sm font-semibold text-[var(--color-ink)]">
                {RULE_LABELS[step.rule]}
              </span>
              <span className="tabular mt-[var(--space-3xs)] block text-lg font-semibold text-[var(--color-ink)]">
                {step.dishes_left}
              </span>
              <span className="mt-[var(--space-3xs)] block text-sm text-[var(--color-ink-2)]">
                {step.says}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
