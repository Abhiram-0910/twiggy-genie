import { FoodMark } from '@/components/FoodMark';
import { Card } from '@/components/ui/card';
import type { ScreenProps } from '../LabDesk';
import { Answer } from '../parts/Answer';
import { Ask } from '../parts/Ask';
import { AddDish, fittingDishes } from '../parts/dishes';
import { Folds } from '../parts/Folds';
import { NothingFits } from '../parts/NothingFits';
import { TableBill } from './TableBill';
import { TableRules } from './TableRules';

const CARDS = 6;

/** Like a page for one place to stay: the story at the left, one card with the decision at the right. */
export function TableChat({ view }: ScreenProps) {
  const { newest, lastSearch, stage } = view;
  const dishes = fittingDishes(view).slice(0, CARDS);
  const nothing = lastSearch && lastSearch.result.fitting_dishes === 0;
  return (
    <main className="mx-auto grid max-w-[1376px] grid-cols-[minmax(0,1fr)] gap-x-16 gap-y-8 px-4 pt-6 pb-32 md:px-8 lg:grid-cols-[minmax(0,1fr)_minmax(400px,448px)] lg:grid-rows-[auto_1fr] lg:pt-12 lg:pb-16">
      <section className="grid content-start gap-6 scroll-mt-[calc(var(--head)+16px)]" data-newest>
        {newest
          ? <p className="w-fit max-w-[60ch] rounded-lg bg-muted px-5 py-3 text-lg">{newest.asked}</p>
          : <h1 className="text-3xl md:text-4xl">What can you eat today?</h1>}
        <Answer view={view} className="font-display text-xl font-medium md:text-2xl" />
      </section>
      <aside className={`lg:col-start-2 lg:row-span-2 lg:row-start-1 ${stage === 'empty' ? 'max-lg:hidden' : ''}`}><TableBill view={view} /></aside>
      <section className="grid content-start gap-8">
        <Ask view={view} />
        {lastSearch && <TableRules key={lastSearch.id} search={lastSearch.result} />}
        {nothing && <NothingFits result={lastSearch.result} view={view} />}
        {dishes.length > 0 && (
          <div>
            <h2 className="text-2xl">Dishes that fit</h2>
            <ul className="mt-4 grid gap-4 sm:grid-cols-2">
              {dishes.map((dish) => (
                <li key={dish.dish_id} className="flex">
                  <Card className="flex flex-1 flex-col gap-5 p-5">
                    <div>
                      <h3 className="flex items-start gap-3 text-lg"><span className="mt-1"><FoodMark type={dish.veg_type} /></span>{dish.name}</h3>
                      <p className="mt-1 text-muted-foreground">{dish.place}</p>
                    </div>
                    <div className="mt-auto flex items-center justify-between gap-4">
                      <p className="tabular-nums"><b className="text-xl font-semibold">₹{dish.price}</b><span className="block">{dish.eta_minutes} min</span></p>
                      <AddDish dish={dish} view={view} />
                    </div>
                  </Card>
                </li>
              ))}
            </ul>
          </div>
        )}
        <Folds view={view} />
      </section>
    </main>
  );
}
