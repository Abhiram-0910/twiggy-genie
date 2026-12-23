import { Plus } from 'lucide-react';
import type { FoundDish, Meal } from '@/contract';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { LabView } from '../use-lab-view';

export type ShownDish = FoundDish & { place: string; cuisine: string };

/** The dishes of the last search, the ones on the bill first. */
export function fittingDishes({ lastSearch, onBill }: LabView): ShownDish[] {
  const all = lastSearch?.result.restaurants.flatMap(({ name, cuisine, dishes }) => dishes.map((dish) => ({ ...dish, place: name, cuisine }))) ?? [];
  return [...all.filter(({ dish_id }) => onBill.has(dish_id)), ...all.filter(({ dish_id }) => !onBill.has(dish_id))];
}

const MEALS: Record<Meal, string> = { breakfast: 'Breakfast', lunch: 'Lunch', snack: 'Snacks', dinner: 'Dinner', late_night: 'Late night' };

/** What suits the hour in India. Real dishes that this guest may order now. */
export function dishesNow({ desk: { suggestions } }: LabView): { title: string; dishes: ShownDish[] | null } {
  if (!suggestions) return { title: 'Open now in Bengaluru', dishes: null };
  const { meal, dishes } = suggestions.now;
  return { title: `${MEALS[meal]} in Bengaluru, open now`, dishes: dishes.map(({ dish, restaurant }) => ({ ...dish, place: restaurant.name, cuisine: restaurant.cuisine })) };
}

/** Three of the 40 sample requests of the data set. */
export const EXAMPLES = ['a vegetarian dinner without dairy under 350', 'jain food, gluten free', 'a dessert under 150'];

export function AddDish({ dish, view, className }: { dish: ShownDish; view: LabView; className?: string }) {
  if (view.onBill.has(dish.dish_id)) return <Badge variant="accent" className="min-h-8">On the bill</Badge>;
  return (
    <Button
      variant="outline" className={className ?? 'px-4'} loading={view.desk.addingDishId === dish.dish_id} disabled={view.busy || view.placing}
      aria-label={`Add ${dish.name} from ${dish.place}`} onClick={() => view.addDish(dish.dish_id)}
    >
      <Plus />Add
    </Button>
  );
}
