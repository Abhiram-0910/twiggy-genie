import { FoodMark } from '@/components/FoodMark';
import { newsOf, STOPS } from '@/components/OrderRoad';
import { Skeleton } from '@/components/ui/skeleton';
import { Amount } from '../parts/Amount';
import { checkRows, Tick } from '../parts/Checks';
import { Notes } from '../parts/Notes';
import { QtyStepper } from '../parts/QtyStepper';
import { YesAction } from '../parts/YesAction';
import type { LabView } from '../use-lab-view';

export function ExpressBill({ view }: { view: LabView }) {
  const { stage, place, lines, total, receipt, bill, order } = view;
  if (!lines.length) {
    return (
      <section aria-label="Your bill" className="rounded-lg border-2 p-6 lg:sticky lg:top-[calc(var(--head)+24px)]">
        <h2 className="text-2xl tracking-tight">Your bill</h2>
        {stage === 'working'
          ? <div className="mt-6 grid gap-4"><Skeleton className="h-16" /><Skeleton className="h-40" /><Skeleton className="h-14" /></div>
          : <p className="mt-2 text-muted-foreground">Ask for food, or add a dish. The bill with five checks comes out here.</p>}
      </section>
    );
  }
  return (
    <section
      data-bill aria-label="Your bill"
      className="flex scroll-mt-[calc(var(--head)+8px)] flex-col rounded-lg border-2 border-foreground lg:sticky lg:top-[calc(var(--head)+24px)] lg:max-h-[calc(100dvh-var(--head)-48px)]"
    >
      <div key={place?.restaurant_id} className="min-h-0 animate-print overflow-y-auto p-4 md:p-6">
        {order && <ExpressStatus view={view} />}
        <h2 className="text-2xl tracking-tight">{place?.name}</h2>
        {receipt && <p className="text-muted-foreground">{receipt.restaurant.cuisine}, {receipt.delivery.distance_km} km, about {receipt.delivery.eta_minutes} min</p>}
        <ul className="mt-3 border-y">
          {lines.map((line) => (
            <li key={line.dish_id} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2 border-b py-3 last:border-b-0">
              <p className="flex min-w-0 items-start gap-2 text-lg font-bold">{line.veg_type && <span className="mt-1"><FoodMark type={line.veg_type} /></span>}{line.name}</p>
              <p className="text-right text-lg font-bold">₹<Amount value={line.unit_price * line.quantity} /></p>
              {order ? <p className="text-muted-foreground">{line.quantity} x ₹{line.unit_price}</p> : (
                <>
                  <QtyStepper line={line} view={view} />
                  <p className="text-right text-muted-foreground tabular-nums">₹{line.unit_price} each</p>
                </>
              )}
            </li>
          ))}
        </ul>
        {!order && (
          <ul className="mt-3 grid" key={bill?.id ?? 'open'}>
            {checkRows(view).map(({ rule, name, short, passed }, i) => (
              <li key={rule} className="flex min-h-8 items-center gap-3">
                <Tick passed={passed} index={i} /><b className="font-bold">{name}</b><span className="ml-auto text-right">{short}</span>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3 flex items-baseline justify-between border-t-2 border-foreground pt-3 text-xl font-bold">
          Total<span className="text-4xl font-extrabold tracking-tight">₹<Amount value={total} /></span>
        </p>
        <div className="mt-4"><Notes view={view} /></div>
      </div>
      <div className="max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:z-20 max-lg:bg-card max-lg:px-4 max-lg:pt-4 max-lg:pb-[max(16px,env(safe-area-inset-bottom))] md:max-lg:px-8 lg:border-t lg:p-6 lg:pt-4">
        <YesAction view={view} />
      </div>
    </section>
  );
}

/** Five blocks that fill up, with the news in large type. */
function ExpressStatus({ view: { order } }: { view: LabView }) {
  if (!order) return null;
  const at = STOPS.findIndex(({ status }) => status === order.status);
  const next = STOPS.find(({ status }) => status === order.next_status);
  return (
    <div className="mb-6 animate-rise">
      <p className="text-2xl font-extrabold tracking-tight" aria-live="polite">{newsOf(order)}</p>
      <ol className="mt-3 grid grid-cols-5 gap-1">
        {STOPS.map(({ status, label }, i) => (
          <li key={status} aria-current={i === at ? 'step' : undefined} className="h-3 overflow-hidden bg-muted">
            <span className="sr-only">{label}</span>
            <span className="block h-full origin-left bg-primary transition-transform duration-400 ease-out" style={{ transform: `scaleX(${i <= at ? 1 : 0})` }} />
          </li>
        ))}
      </ol>
      <p className="mt-2 text-muted-foreground">
        {next && order.seconds_to_next !== null && `Next: ${next.label.toLowerCase()}, in about ${order.seconds_to_next} s. `}Simulated kitchen, faster than real life.
      </p>
    </div>
  );
}
