import { cn } from 'cn';
import { Check } from 'lucide-react';
import { FoodMark } from '@/components/FoodMark';
import { newsOf, STOPS } from '@/components/OrderRoad';
import { Skeleton } from '@/components/ui/skeleton';
import { Amount } from '../parts/Amount';
import { checkRows, Tick } from '../parts/Checks';
import { Notes } from '../parts/Notes';
import { QtyStepper } from '../parts/QtyStepper';
import { YesAction } from '../parts/YesAction';
import type { LabView } from '../use-lab-view';

const paper = 'rounded-lg border bg-card shadow-[0_8px_32px_rgb(0_0_0/0.08)] lg:sticky lg:top-[calc(var(--head)+24px)]';

/** The price and the arrival come first, then what it is made of, then the one button. */
export function TableBill({ view }: { view: LabView }) {
  const { stage, place, lines, total, receipt, bill, order } = view;
  if (!lines.length) {
    return (
      <section aria-label="Your bill" className={cn(paper, 'p-6')}>
        <h2 className="text-2xl">Your bill</h2>
        {stage === 'working'
          ? <div className="mt-6 grid gap-4"><Skeleton className="h-10" /><Skeleton className="h-20" /><Skeleton className="h-40" /><Skeleton className="h-14 rounded-md" /></div>
          : <p className="mt-2 text-muted-foreground">Nothing chosen yet. Ask for food or add a dish, and the checked bill appears here.</p>}
      </section>
    );
  }
  return (
    <section data-bill aria-label="Your bill" className={cn(paper, 'flex scroll-mt-[calc(var(--head)+8px)] flex-col lg:max-h-[calc(100dvh-var(--head)-48px)]')}>
      <div key={place?.restaurant_id} className="min-h-0 animate-print overflow-y-auto p-5 md:p-6">
        <p className="flex flex-wrap items-baseline gap-x-3">
          <span className="text-4xl font-semibold">₹<Amount value={total} /></span>
          <span className="text-lg text-muted-foreground">in total{order ? `, ${order.eta_minutes} min` : receipt && `, about ${receipt.delivery.eta_minutes} min`}</span>
        </p>
        <h2 className="mt-1 text-lg">{place?.name}{receipt && <span className="font-normal text-muted-foreground">, {receipt.delivery.distance_km} km away</span>}</h2>
        {order && <TableStatus view={view} />}
        <ul className="mt-4 grid gap-4">
          {lines.map((line) => (
            <li key={line.dish_id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <div className="min-w-0 flex-[1_1_160px]">
                <p className="flex items-start gap-2 text-lg font-medium">{line.veg_type && <span className="mt-1"><FoodMark type={line.veg_type} /></span>}{line.name}</p>
                <p className="text-muted-foreground tabular-nums">{order && `${line.quantity} x `}₹{line.unit_price}{!order && ' each'}</p>
              </div>
              {order ? <p className="font-medium tabular-nums">₹{line.unit_price * line.quantity}</p> : <QtyStepper line={line} view={view} />}
            </li>
          ))}
        </ul>
        {!order && (
          <ul className="mt-4 rounded-md bg-muted px-4 py-2" key={bill?.id ?? 'open'}>
            {checkRows(view).map(({ rule, name, short, passed }, i) => (
              <li key={rule} className="flex min-h-9 items-center gap-3">
                <Tick passed={passed} index={i} className="size-5" /><span className="text-muted-foreground">{name}</span><span className="ml-auto text-right font-medium">{short}</span>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-4"><Notes view={view} /></div>
      </div>
      <div className="max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:z-20 max-lg:border-t max-lg:bg-card max-lg:p-4 max-lg:pb-[max(16px,env(safe-area-inset-bottom))] md:max-lg:px-8 lg:border-t lg:p-6 lg:pt-4">
        <YesAction view={view} />
        {!order && <p className="mt-2 text-center text-sm text-muted-foreground max-lg:hidden">Nothing is ordered until you say yes.</p>}
      </div>
    </section>
  );
}

/** The five steps from top to bottom. The line grows from one to the next. */
function TableStatus({ view: { order } }: { view: LabView }) {
  if (!order) return null;
  const at = STOPS.findIndex(({ status }) => status === order.status);
  return (
    <div className="mt-4 animate-rise rounded-md bg-muted p-4">
      <p className="font-display text-lg font-semibold" aria-live="polite">{newsOf(order)}</p>
      {at >= 0 && (
        <ol className="mt-3">
          {STOPS.map(({ status, label }, i) => (
            <li key={status} aria-current={i === at ? 'step' : undefined} className="relative flex min-h-10 gap-3 last:min-h-6">
              {i < STOPS.length - 1 && (
                <span className="absolute top-6 bottom-0 left-[11px] w-0.5 bg-border">
                  <span className="block h-full origin-top bg-primary transition-transform duration-400 ease-out" style={{ transform: `scaleY(${i < at ? 1 : 0})` }} />
                </span>
              )}
              <span className={cn('grid size-6 shrink-0 place-items-center rounded-full border-2 bg-card transition-colors duration-200', i <= at && 'border-primary bg-primary text-white')}>
                {i <= at && <Check className="size-4 animate-confirm" strokeWidth={3} aria-hidden="true" />}
              </span>
              <span className={i === at ? 'font-semibold' : 'text-muted-foreground'}>
                {label}{i === at + 1 && order.seconds_to_next !== null && `, in about ${order.seconds_to_next} s`}
              </span>
            </li>
          ))}
        </ol>
      )}
      <p className="mt-3 text-sm text-muted-foreground">Simulated kitchen, faster than real life.</p>
    </div>
  );
}
