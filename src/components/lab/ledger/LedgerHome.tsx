import { MAX_MESSAGE_CHARS } from '@/contract';
import { FoodMark } from '@/components/FoodMark';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import type { ScreenProps } from '../LabDesk';
import { AddDish, dishesNow, EXAMPLES } from '../parts/dishes';

/** What the code checks before a yes is possible, and on which fields. The same rules as in src/domain. */
const CHECKS = [
  ['Diet', 'Every dish fits veg, Jain, egg or no limit', 'Dish type and Jain mark'],
  ['Allergens', 'No dish lists a food you avoid', 'Allergen list of the dish'],
  ['Kitchen', 'The restaurant takes orders now', 'Open or closed'],
  ['Price', 'The total is compared with your limit', 'Price x quantity'],
  ['Arrival', 'The minutes are compared with your limit', 'Preparation and distance'],
] as const;

export function LedgerHome({ view, ask }: ScreenProps) {
  const { composer } = view.genie;
  const { title, dishes } = dishesNow(view);
  return (
    <main className="mx-auto grid max-w-[1440px] gap-8 px-4 py-8 md:px-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-x-12 lg:py-12">
      <section>
        <h1 className="text-3xl tracking-tight md:text-4xl lg:text-5xl">Every order comes with its proof.</h1>
        <p className="mt-4 text-lg text-muted-foreground">Ask for food. You get one bill with five checks and the data behind each. Nothing is ordered until you say yes.</p>
        <form className="mt-8 grid gap-3" onSubmit={(e) => { e.preventDefault(); ask(); }}>
          <label htmlFor="first-ask" className="font-semibold">Your request</label>
          <Textarea id="first-ask" value={composer.value} maxLength={MAX_MESSAGE_CHARS} onChange={(e) => composer.onChange(e.target.value)} className="min-h-28 text-lg" />
          <Button type="submit" size="lg" disabled={!composer.value.trim()}>Get my bill</Button>
        </form>
        <p className="mt-6 font-semibold">Or try one of these</p>
        <ul>
          {EXAMPLES.map((text) => <li key={text}><Button variant="link" size="inline" className="h-auto text-left font-medium whitespace-normal" onClick={() => ask(text)}>{text}</Button></li>)}
        </ul>
      </section>
      <div className="grid content-start gap-8">
        <section className="rounded-md border bg-card">
          <h2 className="border-b px-4 py-4 text-xl md:px-6">Checked before every yes</h2>
          <table className="w-full text-left">
            <thead className="border-b text-sm text-muted-foreground max-md:sr-only">
              <tr><th scope="col" className="px-6 py-2 font-medium">Check</th><th scope="col" className="px-2 py-2 font-medium">Rule</th><th scope="col" className="px-6 py-2 font-medium">Data it rests on</th></tr>
            </thead>
            <tbody>
              {CHECKS.map(([name, rule, data]) => (
                <tr key={name} className="border-b last:border-b-0 max-md:grid max-md:gap-0.5 max-md:px-4 max-md:py-3">
                  <th scope="row" className="font-semibold md:px-6 md:py-3">{name}</th>
                  <td className="md:px-2 md:py-3">{rule}</td>
                  <td className="text-muted-foreground md:px-6 md:py-3">{data}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        <section className="rounded-md border bg-card">
          <h2 className="border-b px-4 py-4 text-xl md:px-6">{title}</h2>
          <ul>
            {dishes?.map((dish) => (
              <li key={dish.dish_id} className="grid grid-cols-[1fr_auto] items-center gap-x-4 border-b px-4 py-2 last:border-b-0 md:grid-cols-[1fr_64px_72px_auto] md:px-6">
                <p className="flex min-w-0 items-start gap-2"><span className="mt-0.5"><FoodMark type={dish.veg_type} /></span><span><b className="font-semibold">{dish.name}</b><span className="block text-muted-foreground">{dish.place}<span className="tabular-nums md:hidden">, ₹{dish.price}, {dish.eta_minutes} min</span></span></span></p>
                <span className="text-right font-semibold tabular-nums max-md:hidden">₹{dish.price}</span>
                <span className="text-right tabular-nums max-md:hidden">{dish.eta_minutes} min</span>
                <AddDish dish={dish} view={view} />
              </li>
            )) ?? <li className="p-6"><Skeleton className="h-40" /></li>}
          </ul>
        </section>
      </div>
    </main>
  );
}
