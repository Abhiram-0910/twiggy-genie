import { MAX_MESSAGE_CHARS } from '@/contract';
import { FoodMark } from '@/components/FoodMark';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import type { ScreenProps } from '../LabDesk';
import { AddDish, dishesNow, EXAMPLES } from '../parts/dishes';

export function TableHome({ view, ask }: ScreenProps) {
  const { composer } = view.genie;
  const { title, dishes } = dishesNow(view);
  return (
    <main className="mx-auto max-w-[1440px] px-4 py-10 md:px-8 lg:py-16">
      <section className="mx-auto max-w-[960px] md:text-center">
        <h1 className="text-4xl lg:text-5xl">What can you eat today?</h1>
        <p className="mx-auto mt-4 max-w-[60ch] text-lg text-muted-foreground md:text-xl">Say it in your own words. Genie finds dishes that fit, shows one checked bill, and waits for your yes.</p>
        <form
          className="mt-8 grid gap-2 rounded-lg border border-input bg-card p-3 text-left shadow-[0_8px_32px_rgb(0_0_0/0.06)] transition-colors duration-150 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary md:grid-cols-[1fr_auto] md:items-end"
          onSubmit={(e) => { e.preventDefault(); ask(); }}
        >
          <label htmlFor="first-ask" className="sr-only">What do you want to eat?</label>
          <Textarea
            id="first-ask" value={composer.value} maxLength={MAX_MESSAGE_CHARS} onChange={(e) => composer.onChange(e.target.value)}
            className="min-h-14 border-0 px-3 py-3 text-lg focus-visible:ring-0 md:text-xl"
          />
          <Button type="submit" size="lg" disabled={!composer.value.trim()}>Ask Genie</Button>
        </form>
        <div className="mt-6 flex flex-wrap gap-2 md:justify-center">
          {EXAMPLES.map((text) => (
            <Button key={text} variant="secondary" className="h-auto min-h-12 px-5 py-2 text-left font-medium whitespace-normal" onClick={() => ask(text)}>{text}</Button>
          ))}
        </div>
      </section>
      <section className="mt-14 lg:mt-20">
        <h2 className="text-2xl md:text-3xl">{title}</h2>
        <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6">
          {dishes?.map((dish) => (
            <li key={dish.dish_id} className="flex">
              <Card className="flex flex-1 flex-col gap-6">
                <div>
                  <h3 className="flex items-start gap-3 text-xl"><span className="mt-1"><FoodMark type={dish.veg_type} /></span>{dish.name}</h3>
                  <p className="mt-1 text-muted-foreground">{dish.place}, {dish.cuisine}</p>
                </div>
                <div className="mt-auto flex items-center justify-between gap-4">
                  <p className="tabular-nums"><b className="block text-2xl font-semibold">₹{dish.price}</b>{dish.eta_minutes} min</p>
                  <AddDish dish={dish} view={view} />
                </div>
              </Card>
            </li>
          )) ?? [0, 1, 2].map((i) => <li key={i}><Skeleton className="h-48 rounded-lg" /></li>)}
        </ul>
      </section>
    </main>
  );
}
