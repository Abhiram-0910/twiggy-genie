import type { SearchResult } from '@/contract';
import { ruleWords } from '@/components/lib/rule-words';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import type { LabView } from '../use-lab-view';

/** Zero dishes left: which rule took the last ones, and the nearest safe dish. Diet and allergens are never loosened. */
export function NothingFits({ result, view }: { result: SearchResult; view: LabView }) {
  const { nearest_miss: near, removed_last_dishes, counts, city } = result;
  const last = counts.find(({ rule }) => rule === removed_last_dishes);
  return (
    <Card className="grid gap-4">
      <h2 className="text-2xl">Nothing in {city} fits every rule</h2>
      {last && <p>The last dishes went with the rule “{ruleWords(last).label}”.</p>}
      {near && (
        <>
          <p>
            Closest safe dish: <b className="font-semibold">{near.dish.name}</b> from {near.restaurant.name}, ₹{near.dish.price}, {near.dish.eta_minutes} min.{' '}
            {near.breaks.map(({ rule, wanted, actual }) => `Wanted ${rule}: ${wanted}, it is ${actual}.`).join(' ')}
          </p>
          <Button variant="outline" className="w-fit" loading={view.desk.addingDishId === near.dish.dish_id} onClick={() => view.addDish(near.dish.dish_id)}>Take it anyway</Button>
        </>
      )}
    </Card>
  );
}
