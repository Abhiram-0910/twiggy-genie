import { ArrowRight } from 'lucide-react';
import { MAX_MESSAGE_CHARS } from '@/contract';
import { FoodMark } from '@/components/FoodMark';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import type { ScreenProps } from '../LabDesk';
import { AddDish, dishesNow, EXAMPLES } from '../parts/dishes';

export function ExpressHome({ view, ask }: ScreenProps) {
  const { composer } = view.genie;
  const { title, dishes } = dishesNow(view);
  return (
    <main className="mx-auto grid max-w-[1440px] gap-12 px-4 py-8 md:px-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,520px)] lg:gap-16 lg:py-14">
      <section>
        <h1 className="text-4xl tracking-tight md:text-5xl lg:text-6xl">Order in one sentence.</h1>
        <p className="mt-4 max-w-[56ch] text-lg md:text-xl">Genie checks diet, allergens, price and arrival in code. Nothing is ordered until you say yes.</p>
        <form className="mt-8 grid gap-4" onSubmit={(e) => { e.preventDefault(); ask(); }}>
          <label htmlFor="first-ask" className="text-lg font-bold">What do you want to eat?</label>
          <Textarea
            id="first-ask" value={composer.value} maxLength={MAX_MESSAGE_CHARS} onChange={(e) => composer.onChange(e.target.value)}
            className="min-h-32 border-2 border-foreground p-4 text-lg md:text-xl"
          />
          <Button type="submit" size="lg" disabled={!composer.value.trim()}>Find my food<ArrowRight /></Button>
        </form>
        <ul className="mt-8 border-t-2 border-foreground" aria-label="Examples">
          {EXAMPLES.map((text) => (
            <li key={text} className="border-b">
              <Button variant="ghost" size="lg" className="h-auto min-h-14 w-full justify-between rounded-none px-0 py-3 text-left whitespace-normal hover:px-4" onClick={() => ask(text)}>
                {text}<ArrowRight />
              </Button>
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h2 className="text-2xl tracking-tight">{title}</h2>
        <ul className="mt-4 border-t-2 border-foreground">
          {dishes?.map((dish) => (
            <li key={dish.dish_id} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 border-b py-4">
              <div className="min-w-0">
                <h3 className="flex items-start gap-2 text-lg"><span className="mt-1"><FoodMark type={dish.veg_type} /></span>{dish.name}</h3>
                <p className="text-muted-foreground">{dish.place}</p>
                <p className="mt-1 text-lg font-bold tabular-nums">₹{dish.price}<span className="ml-4 font-medium">{dish.eta_minutes} min</span></p>
              </div>
              <AddDish dish={dish} view={view} />
            </li>
          )) ?? [0, 1, 2, 3].map((i) => <li key={i} className="border-b py-4"><Skeleton className="h-20" /></li>)}
        </ul>
      </section>
    </main>
  );
}
