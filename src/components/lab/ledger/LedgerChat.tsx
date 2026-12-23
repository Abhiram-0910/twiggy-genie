import { FoodMark } from '@/components/FoodMark';
import type { ScreenProps } from '../LabDesk';
import { Answer } from '../parts/Answer';
import { Ask } from '../parts/Ask';
import { AddDish, fittingDishes } from '../parts/dishes';
import { Folds } from '../parts/Folds';
import { NothingFits } from '../parts/NothingFits';
import { LedgerBill } from './LedgerBill';
import { LedgerFunnel } from './LedgerFunnel';

const ROWS = 5;

/** The bill has the middle of the page. The conversation stands at its left, the way to it at its right. */
export function LedgerChat({ view }: ScreenProps) {
  const { newest, lastSearch, stage } = view;
  const dishes = fittingDishes(view).slice(0, ROWS);
  const nothing = lastSearch && lastSearch.result.fitting_dishes === 0;
  return (
    <main className="mx-auto grid max-w-[1440px] grid-cols-[minmax(0,1fr)] items-start gap-4 px-4 pt-4 pb-32 md:px-8 lg:grid-cols-[320px_minmax(0,1fr)] lg:gap-6 lg:pt-6 lg:pb-8 xl:grid-cols-[320px_minmax(0,1fr)_320px]">
      <section className="content-start gap-4 max-lg:contents lg:sticky lg:top-[calc(var(--head)+24px)] lg:grid">
        <div className="scroll-mt-[calc(var(--head)+16px)]" data-newest>
          <h1 className="text-sm font-medium text-muted-foreground">You said</h1>
          <p className="text-lg font-semibold">{newest?.asked ?? 'Nothing asked yet'}</p>
        </div>
        <Answer view={view} className="text-lg" />
        {/* On a phone the bill comes before the reply box. */}
        <Ask view={view} className="max-lg:order-2" />
        <Folds view={view} className="max-lg:hidden" proofs={false} />
      </section>
      <div className={`max-lg:order-1 ${stage === 'empty' ? 'max-lg:hidden' : ''}`}><LedgerBill view={view} /></div>
      <aside className="grid gap-4 max-lg:order-3 lg:col-start-2 lg:gap-6 xl:col-start-3">
        {lastSearch && <LedgerFunnel key={lastSearch.id} search={lastSearch.result} />}
        {nothing && <NothingFits result={lastSearch.result} view={view} />}
        {dishes.length > 0 && (
          <section className="rounded-md border bg-card">
            <h2 className="border-b px-4 py-3 text-lg">Dishes that fit</h2>
            <ul>
              {dishes.map((dish) => (
                <li key={dish.dish_id} className="grid grid-cols-[1fr_auto] items-center gap-x-3 border-b px-4 py-2 last:border-b-0">
                  <div className="flex min-w-0 items-start gap-2">
                    <span className="mt-0.5"><FoodMark type={dish.veg_type} /></span>
                    <p className="min-w-0"><b className="font-semibold">{dish.name}</b><span className="block text-muted-foreground">{dish.place}</span><span className="tabular-nums">₹{dish.price}, {dish.eta_minutes} min</span></p>
                  </div>
                  <AddDish dish={dish} view={view} className="px-3" />
                </li>
              ))}
            </ul>
          </section>
        )}
        <Folds view={view} className="lg:hidden" proofs={false} />
      </aside>
    </main>
  );
}
