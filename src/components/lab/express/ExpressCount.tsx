import { cn } from 'cn';
import type { SearchResult } from '@/contract';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { Amount } from '../parts/Amount';
import { useNarrowing } from '../parts/use-narrowing';

/** One very large number that shrinks with each rule. */
export function ExpressCount({ search }: { search: SearchResult }) {
  const { rows, step, now, done } = useNarrowing(search.counts);
  const fit = search.fitting_dishes;
  return (
    <section aria-label={`${rows[0]!.left} dishes checked, ${fit} fit`}>
      <div className="flex items-center gap-4 lg:gap-6">
        <Amount value={now.left} className="text-5xl font-extrabold tracking-tighter md:text-6xl lg:text-[7rem] lg:leading-none" />
        <div key={done ? 'done' : now.rule} className="min-w-0 animate-rise">
          <p className="text-xl font-bold md:text-2xl">{done ? (fit === 1 ? 'dish fits every rule' : 'dishes fit every rule') : now.label}</p>
          <p className="text-muted-foreground md:text-lg">{done ? `of ${rows[0]!.left} in ${search.city}` : step ? `${now.removed} left out` : 'all dishes in the city'}</p>
        </div>
      </div>
      <ol className="mt-4 grid auto-cols-fr grid-flow-col gap-1 md:gap-2">
        {rows.map((row, i) => (
          <li key={row.rule}>
            <span className={cn('block h-2 origin-left bg-muted transition-colors duration-200', i <= step && 'bg-foreground', done && i === rows.length - 1 && 'bg-primary')} />
            {rows.length <= 8 && (
              <Tooltip>
                <TooltipTrigger className="mt-1 hidden min-h-12 w-full text-left text-sm md:max-lg:block xl:block">
                  <b className="block text-base font-bold tabular-nums">{i <= step ? row.left : ' '}</b>{row.label}
                </TooltipTrigger>
                <TooltipContent>{row.says}{row.removed > 0 && `: ${row.removed} dishes left out`}</TooltipContent>
              </Tooltip>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
