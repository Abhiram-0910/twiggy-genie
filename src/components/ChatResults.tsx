'use client';

import type { Menu, SearchResult } from '@/contract';
import { DishCard } from './DishCard';
import { RuleStrip } from './RuleStrip';

type ChatResultsProps = {
  result: SearchResult;
  activeMenu: Menu | null;
  menuLoadingId: string | null;
  addingDishId: string | null;
  hideCounts?: boolean;
  excludeDishIds?: string[];
  onAddDish: (dishId: string) => void;
  onOpenMenu: (restaurantId: string) => void;
  onCloseMenu: () => void;
};

export function ChatResults({
  result,
  activeMenu,
  menuLoadingId,
  addingDishId,
  hideCounts = false,
  excludeDishIds = [],
  onAddDish,
  onOpenMenu,
  onCloseMenu,
}: ChatResultsProps) {
  const excluded = new Set(excludeDishIds);
  const restaurants = excluded.size
    ? result.restaurants
        .map((rest) => ({
          ...rest,
          dishes: rest.dishes.filter((d) => !excluded.has(d.dish_id)),
        }))
        .filter((rest) => rest.dishes.length > 0)
    : result.restaurants;

  return (
    <div className="flex flex-col gap-[var(--space-md)]">
      {!hideCounts && result.counts.length > 0 && <div className="counter"><RuleStrip counts={result.counts} /></div>}

      {result.restaurants.length === 0 ? (
        <section className="ledger-well p-[var(--space-md)]">
          <h3 className="font-sans text-base font-semibold text-[var(--color-ink)]">
            No exact match in {result.city}
          </h3>
          <p className="mt-[var(--space-2xs)] text-sm text-[var(--color-ink-2)]">
            Diet and allergen rules are never relaxed.
            {result.removed_last_dishes
              ? ` The ${result.removed_last_dishes} rule removed the last dishes.`
              : ''}
          </p>

          {result.nearest_miss && (
            <div className="mt-[var(--space-md)] flex flex-col gap-[var(--space-sm)]">
              <p className="text-sm font-semibold text-[var(--color-ink)]">
                Closest fitting dish (breaks {result.nearest_miss.breaks.length}{' '}
                {result.nearest_miss.breaks.length === 1 ? 'wish' : 'wishes'}):
              </p>
              <ul className="list-disc pl-5 m-0 text-sm text-[var(--color-ink-2)]">
                {result.nearest_miss.breaks.map((b, i) => (
                  <li key={i}>
                    {b.rule}: wanted {b.wanted}, actual {b.actual}
                  </li>
                ))}
              </ul>
              <div className="max-w-sm">
                <DishCard
                  dish={result.nearest_miss.dish}
                  etaMinutes={result.nearest_miss.dish.eta_minutes}
                  restaurantName={`${result.nearest_miss.restaurant.name} (${result.nearest_miss.restaurant.cuisine})`}
                  adding={addingDishId === result.nearest_miss.dish.dish_id}
                  onAdd={onAddDish}
                />
              </div>
            </div>
          )}
        </section>
      ) : (
        <div className="flex flex-col gap-[var(--space-lg)]">
          <p className="text-sm text-[var(--color-ink-2)]">
            {result.fitting_dishes} fitting {result.fitting_dishes === 1 ? 'dish' : 'dishes'} in{' '}
            {result.city}. {result.ranking}
          </p>

          {restaurants.map((rest) => {
            const menuOpen = activeMenu?.restaurant.restaurant_id === rest.restaurant_id;
            const loadingThisMenu = menuLoadingId === rest.restaurant_id;

            return (
              <section key={rest.restaurant_id} className="flex flex-col gap-[var(--space-sm)]">
                <div className="flex flex-wrap items-baseline justify-between gap-[var(--space-sm)] border-b border-[var(--color-rule)] pb-[var(--space-xs)]">
                  <div className="min-w-0">
                    <h3 className="text-lg font-semibold text-[var(--color-ink)]">{rest.name}</h3>
                    <p className="text-sm text-[var(--color-ink-2)]">
                      {rest.cuisine}, rating {rest.rating.toFixed(1)}, {rest.distance_km.toFixed(1)} km away,{' '}
                      {rest.is_open ? `open ${rest.open_hours}` : 'closed'}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={loadingThisMenu}
                    aria-busy={loadingThisMenu}
                    onClick={() => (menuOpen ? onCloseMenu() : onOpenMenu(rest.restaurant_id))}
                    className="btn-quiet shrink-0 min-h-10 px-[var(--space-sm)] text-sm"
                  >
                    {loadingThisMenu ? 'Loading menu…' : menuOpen ? 'Hide full menu' : 'Full menu (25)'}
                  </button>
                </div>

                {menuOpen && activeMenu ? (
                  <div className={`grid grid-cols-1 gap-[var(--space-sm)] ${activeMenu.dishes.length > 1 ? 'md:grid-cols-2' : ''}`}>
                    {activeMenu.dishes.map((dish) => (
                      <DishCard
                        key={dish.dish_id}
                        dish={dish}
                        allowed={dish.allowed}
                        why={dish.why}
                        adding={addingDishId === dish.dish_id}
                        onAdd={onAddDish}
                      />
                    ))}
                  </div>
                ) : (
                  <div className={`grid grid-cols-1 gap-[var(--space-sm)] ${rest.dishes.length > 1 ? 'md:grid-cols-2' : ''}`}>
                    {rest.dishes.map((dish) => (
                      <DishCard
                        key={dish.dish_id}
                        dish={dish}
                        etaMinutes={dish.eta_minutes}
                        adding={addingDishId === dish.dish_id}
                        onAdd={onAddDish}
                      />
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
