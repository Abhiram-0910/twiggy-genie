import { cn } from 'cn';
import type { SearchResult } from '@/contract';
import { useNarrowing } from '../parts/use-narrowing';

/** A calm list: one line for each rule, with what it left out. The lines come one after another. */
export function TableRules({ search }: { search: SearchResult }) {
  const { rows, step, done } = useNarrowing(search.counts);
  const first = rows[0]!;
  return (
    <section aria-label={`${first.left} dishes checked, ${search.fitting_dishes} fit`}>
      <h2 className="text-2xl">How {first.left} dishes became {search.fitting_dishes}</h2>
      <ol className="mt-4 rounded-lg bg-muted px-5 py-2 md:px-6">
        {rows.map(({ rule, label, left, removed }, i) => (
          <li
            key={rule}
            className={cn(
              'grid min-h-12 grid-cols-[1fr_auto_64px] items-center gap-4 border-b py-2 transition-[opacity,transform] duration-200 ease-out last:border-b-0',
              i > step && 'translate-y-2 opacity-0', done && i === rows.length - 1 && 'font-semibold text-primary',
            )}
          >
            <span className="text-lg">{label}</span>
            <span className="text-muted-foreground">{i === 0 ? 'all dishes' : removed ? `${removed} left out` : 'nothing left out'}</span>
            <span className="text-right text-xl font-semibold tabular-nums">{left}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
