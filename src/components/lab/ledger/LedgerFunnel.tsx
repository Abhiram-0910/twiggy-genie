import type { SearchResult } from '@/contract';
import { Amount } from '../parts/Amount';
import { useNarrowing } from '../parts/use-narrowing';

/** One bar for each rule. Its length is the share of dishes that is left. */
export function LedgerFunnel({ search }: { search: SearchResult }) {
  const { rows, step, now } = useNarrowing(search.counts);
  const all = rows[0]!.left || 1;
  return (
    <section aria-label={`${rows[0]!.left} dishes checked, ${search.fitting_dishes} fit`} className="rounded-md border bg-card">
      <h2 className="flex items-baseline justify-between border-b px-4 py-3 text-lg">Dishes left<Amount value={now.left} className="text-2xl" /></h2>
      <ol className="grid grid-cols-1 px-4 py-2 md:max-xl:grid-cols-2 md:max-xl:gap-x-8">
        {rows.map(({ rule, label, left, removed }, i) => (
          <li key={rule} className="py-1.5">
            <p className="flex justify-between gap-4 tabular-nums">
              <span>{label}</span>
              <span className={i > step ? 'opacity-0' : ''}>{removed > 0 && <span className="mr-3 text-muted-foreground">-{removed}</span>}<b className="inline-block w-9 text-right font-semibold">{left}</b></span>
            </p>
            <span className="mt-1 block h-1.5 bg-muted">
              <span className="block h-full origin-left bg-primary transition-transform duration-200 ease-out" style={{ transform: `scaleX(${i <= step ? left / all : (rows[Math.max(0, i - 1)]!.left / all)})`, opacity: i <= step ? 1 : 0 }} />
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
