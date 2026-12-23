import { FoodMark } from '@/components/FoodMark';
import { Skeleton } from '@/components/ui/skeleton';
import { Amount } from '../parts/Amount';
import { checkRows, Tick } from '../parts/Checks';
import { Notes } from '../parts/Notes';
import { QtyStepper } from '../parts/QtyStepper';
import { YesAction } from '../parts/YesAction';
import type { LabView } from '../use-lab-view';
import { LedgerStatus } from './LedgerStatus';

const clock = (iso: string) => new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });
const num = 'text-right tabular-nums';

/** A statement: exact columns, the checks with their data, and the total beside the yes. */
export function LedgerBill({ view }: { view: LabView }) {
  const { stage, place, lines, total, bill, order } = view;
  if (!lines.length) {
    return (
      <section aria-label="Your bill" className="rounded-md border bg-card p-6">
        <h2 className="text-2xl">Bill</h2>
        {stage === 'working'
          ? <div className="mt-6 grid gap-4"><Skeleton className="h-12" /><Skeleton className="h-16" /><Skeleton className="h-60" /><Skeleton className="h-14" /></div>
          : <p className="mt-2 text-muted-foreground">No dishes yet. The bill with its five checks is written here.</p>}
      </section>
    );
  }
  return (
    <section data-bill aria-label="Your bill" className="flex scroll-mt-[calc(var(--head)+8px)] flex-col rounded-md border bg-card">
      <div key={place?.restaurant_id} className="animate-print">
        <header className="flex flex-wrap items-baseline justify-between gap-x-6 border-b px-4 py-3 md:px-6 md:py-4">
          <h2 className="text-2xl">{place?.name}</h2>
          <p className="text-muted-foreground tabular-nums">
            {order ? `Placed at ${clock(order.placed_at)}` : bill ? `Valid until ${clock(bill.expires_at)}` : 'Not checked yet'}
          </p>
        </header>
        {order && <LedgerStatus order={order} />}
        <table className="w-full">
          <thead className="border-b text-sm text-muted-foreground max-md:sr-only">
            <tr>
              <th scope="col" className="py-2 pl-4 text-left font-medium md:pl-6">Dish</th>
              <th scope="col" className="px-2 text-center font-medium">Quantity</th>
              <th scope="col" className={`${num} px-2 font-medium max-md:hidden`}>Rate</th>
              <th scope="col" className={`${num} pr-4 font-medium md:pr-6`}>Amount</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((line) => (
              <tr key={line.dish_id} className="border-b max-md:grid max-md:grid-cols-[1fr_auto] max-md:items-center max-md:py-2">
                <td className="py-2 pl-4 max-md:col-span-2 max-md:pr-4 md:pl-6"><span className="flex items-start gap-2 font-medium">{line.veg_type && <span className="mt-0.5"><FoodMark type={line.veg_type} /></span>}{line.name}</span></td>
                <td className="px-2 py-2 max-md:pl-4">{order ? <p className="tabular-nums md:text-center">{line.quantity}<span className="text-muted-foreground md:hidden"> x ₹{line.unit_price}</span></p> : <QtyStepper line={line} view={view} className="md:mx-auto" />}</td>
                <td className={`${num} px-2 max-md:hidden`}>₹{line.unit_price}</td>
                <td className={`${num} pr-4 font-medium md:pr-6`}>₹<Amount value={line.unit_price * line.quantity} /></td>
              </tr>
            ))}
          </tbody>
        </table>
        <table className="w-full" key={bill?.id ?? order?.order_id ?? 'open'}>
          <caption className="sr-only">The five checks</caption>
          <tbody>
            {checkRows(view).map(({ rule, name, short, passed, says, based_on }, i) => (
              <tr key={rule} className="border-b align-top">
                <td className="w-10 py-2 pl-4 md:pl-6"><Tick passed={passed} index={i} className="size-5 translate-y-0.5" /></td>
                <th scope="row" className="py-2 pl-3 text-left font-semibold md:w-28">{name}</th>
                <td className="py-2 pr-4 text-right md:hidden">{short}</td>
                <td className="px-2 py-2 max-md:hidden">{says || short}</td>
                <td className="py-2 pr-6 text-sm leading-6 text-muted-foreground max-2xl:hidden">{based_on}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="px-4 py-3 md:px-6"><Notes view={view} /></div>
      </div>
      <footer className="z-20 border-t bg-card max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:p-4 max-lg:pb-[max(16px,env(safe-area-inset-bottom))] md:flex md:items-center md:justify-between md:gap-8 md:max-lg:px-8 lg:sticky lg:bottom-0 lg:rounded-b-md lg:px-6 lg:py-4">
        <p className="flex items-baseline gap-3 max-md:mb-2 max-md:justify-between"><span className="text-muted-foreground">{order ? 'Total' : 'Total to pay'}</span><span className="text-2xl font-semibold md:text-4xl">₹<Amount value={total} /></span></p>
        <div className="md:w-80"><YesAction view={view} /></div>
      </footer>
    </section>
  );
}
