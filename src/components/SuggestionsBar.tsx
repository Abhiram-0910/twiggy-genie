'use client';

import { useState } from 'react';
import type { Meal } from '@/contract';
import type { OrderDesk } from './lib/use-order-desk';

const MEALS: Record<Meal, string> = { breakfast: 'Breakfast', lunch: 'Lunch', snack: 'Snack', dinner: 'Dinner', late_night: 'Late night' };

/** Two quick ways beside the request box: what the user ordered before, and what suits the hour. */
export function SuggestionsBar({ desk, onAddDish }: { desk: OrderDesk; onAddDish: (dishId: string) => void }) {
  const [note, setNote] = useState<string | null>(null);
  if (!desk.suggestions) return null;
  const { usual, not_today, now } = desk.suggestions;
  const [mine] = usual;
  const [blocked] = not_today;
  const [pick] = now.dishes;
  const meal = MEALS[now.meal];

  const button = (label: string, dishId: string | undefined, why: string) => (
    <button
      type="button"
      disabled={dishId !== undefined && desk.addingDishId === dishId}
      onClick={() => {
        setNote(dishId ? null : why);
        if (dishId) onAddDish(dishId);
      }}
      className="btn-mini text-left"
    >
      {label}
    </button>
  );

  return (
    <div>
      <div className="flex flex-wrap gap-2" data-testid="suggestions-bar">
        {button(
          mine ? `${mine.times === 1 ? 'Last time' : 'Your usual'}: ${mine.dish.name} (₹${mine.dish.price})` : 'Your usual',
          mine?.dish.dish_id,
          blocked ? `${blocked.name} from ${blocked.restaurant} is not available today: ${blocked.why}`
            : 'No eligible past orders yet. Your usual appears after your first completed order.',
        )}
        {button(pick ? `${meal} pick: ${pick.dish.name} (₹${pick.dish.price})` : `${meal} suggestion`, pick?.dish.dish_id, now.says)}
      </div>
      {note && <p role="status" className="mt-2 text-[15px]">{note}</p>}
    </div>
  );
}
