import { cn } from 'cn';
import { FoodMark } from '@/components/FoodMark';
import type { ScreenProps } from '../LabDesk';
import { Answer } from '../parts/Answer';
import { Ask } from '../parts/Ask';
import { AddDish, fittingDishes } from '../parts/dishes';
import { Folds } from '../parts/Folds';
import { NothingFits } from '../parts/NothingFits';
import { ExpressBill } from './ExpressBill';
import { ExpressCount } from './ExpressCount';

const ROWS = 5;

/** Words and one large number at the left, the bill as a rail at the right. */
export function ExpressChat({ view }: ScreenProps) {
  const { newest, lastSearch, stage } = view;
  const dishes = fittingDishes(view).slice(0, ROWS);
  const nothing = lastSearch && lastSearch.result.fitting_dishes === 0;
  return (
    <main className="mx-auto grid max-w-[1440px] grid-cols-[minmax(0,1fr)] gap-x-16 gap-y-6 px-4 pt-6 pb-44 md:px-8 lg:grid-cols-[minmax(0,1fr)_minmax(420px,520px)] lg:grid-rows-[auto_1fr] lg:pt-8 lg:pb-12">
      <section className="grid content-start gap-6 scroll-mt-[calc(var(--head)+16px)]" data-newest>
        <h1 className="max-w-[60ch] text-lg font-medium md:text-xl">{newest?.asked ?? 'What do you want to eat?'}</h1>
        {lastSearch && <ExpressCount key={lastSearch.id} search={lastSearch.result} />}
        <Answer view={view} className="text-lg md:text-xl" />
      </section>
      <aside className={`lg:col-start-2 lg:row-span-2 lg:row-start-1 ${stage === 'empty' ? 'max-lg:hidden' : ''}`}><ExpressBill view={view} /></aside>
      <section className="grid content-start gap-6">
        {/* On a phone the reply box stands on top of the yes button, so both are always under the thumb. */}
        <Ask
          view={view}
          className={cn(
            'z-20 bg-background max-lg:fixed max-lg:inset-x-0 max-lg:border-t-2 max-lg:border-foreground max-lg:px-4 max-lg:pt-3 md:max-lg:px-8 lg:sticky lg:bottom-0 lg:order-last lg:border-t lg:py-4',
            stage === 'empty' || stage === 'working' ? 'max-lg:bottom-0 max-lg:pb-[max(16px,env(safe-area-inset-bottom))]' : 'max-lg:bottom-[calc(72px+max(16px,env(safe-area-inset-bottom)))]',
          )}
        />
        {nothing && <NothingFits result={lastSearch.result} view={view} />}
        {dishes.length > 0 && (
          <ul className="border-t-2 border-foreground" aria-label="Dishes that fit">
            {dishes.map((dish) => (
              <li key={dish.dish_id} className="grid grid-cols-[1fr_auto] items-center gap-4 border-b py-3 xl:grid-cols-[1fr_72px_80px_132px]">
                <div className="flex min-w-0 items-start gap-3">
                  <span className="mt-1"><FoodMark type={dish.veg_type} /></span>
                  <div className="min-w-0">
                    <h3 className="text-lg font-bold">{dish.name}</h3>
                    <p className="text-muted-foreground">{dish.place}<span className="font-semibold text-foreground tabular-nums xl:hidden">, ₹{dish.price}, {dish.eta_minutes} min</span></p>
                  </div>
                </div>
                <span className="text-right text-lg font-bold tabular-nums max-xl:hidden">₹{dish.price}</span>
                <span className="text-right text-lg tabular-nums max-xl:hidden">{dish.eta_minutes} min</span>
                <span className="justify-self-end"><AddDish dish={dish} view={view} /></span>
              </li>
            ))}
          </ul>
        )}
        <Folds view={view} />
      </section>
    </main>
  );
}
