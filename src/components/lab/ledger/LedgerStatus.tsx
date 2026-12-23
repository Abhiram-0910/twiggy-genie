import { cn } from 'cn';
import type { Order } from '@/contract';
import { newsOf, STOPS } from '@/components/OrderRoad';

/** The five steps as columns, with what is done, what runs and what comes. */
export function LedgerStatus({ order }: { order: Order }) {
  const at = STOPS.findIndex(({ status }) => status === order.status);
  const next = STOPS.find(({ status }) => status === order.next_status);
  return (
    <div className="animate-rise border-b bg-primary-soft px-4 py-4 md:px-6">
      <p className="text-xl font-semibold" aria-live="polite">{newsOf(order)}</p>
      {at >= 0 && (
        <ol className="mt-3 grid grid-cols-5 gap-x-1 md:gap-x-2">
          {STOPS.map(({ status, label }, i) => (
            <li key={status} aria-current={i === at ? 'step' : undefined}>
              <span className="block h-1.5 overflow-hidden bg-border">
                <span className="block h-full origin-left bg-primary transition-transform duration-400 ease-out" style={{ transform: `scaleX(${i <= at ? 1 : 0})` }} />
              </span>
              <span className={cn('mt-1 block max-md:sr-only', i === at && 'font-semibold')}>{label}</span>
              <span className="block text-sm leading-7 text-muted-foreground tabular-nums max-md:sr-only">
                {i < at ? 'done' : i === at ? 'now' : i === at + 1 && order.seconds_to_next !== null ? `in ${order.seconds_to_next} s` : 'later'}
              </span>
            </li>
          ))}
        </ol>
      )}
      {next && order.seconds_to_next !== null && <p className="mt-2 md:hidden">Next: {next.label.toLowerCase()}, in about {order.seconds_to_next} s</p>}
      <p className="mt-2 text-sm text-muted-foreground">Simulated kitchen, faster than real life.</p>
    </div>
  );
}
