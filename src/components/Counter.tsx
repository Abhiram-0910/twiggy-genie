'use client';

import { useRef } from 'react';
import type { SearchResult } from '@/contract';
import { FoodMark } from './FoodMark';
import { ruleWords } from './lib/rule-words';
import { useCounter } from './lib/use-counter';
import { RuleStrip } from './RuleStrip';

const ROWS = 5;

type CounterProps = {
  search: SearchResult;
  /** True as soon as something more important than the counter is there: the bill, a question, the end of the answer. */
  hurry: boolean;
  /** Genie's own sentence. While it is missing, the counter says what each rule does. */
  sentence: string | null;
  /** The step that Genie is at right now, for the time between the counter and the sentence. */
  working?: string;
  /** Genie waits for an answer. */
  asking: boolean;
  onBill: Set<string>;
  addingDishId: string | null;
  onAddDish: (dishId: string) => void;
};

export function Counter({ search, hurry, sentence, working, asking, onBill, addingDishId, onAddDish }: CounterProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const { moves, step, done } = useCounter(search.counts, hurry, canvas);
  const { counts } = search;
  const total = counts[0]?.dishes_left ?? 0;
  const summary = `${total} dishes checked, ${search.fitting_dishes} fit`;
  const dishes = search.restaurants.flatMap((place) => place.dishes.map((dish) => ({ ...dish, place: place.name })));
  // The dish on the bill comes first, also when it is not among the first five.
  const rows = [...dishes.filter((d) => onBill.has(d.dish_id)), ...dishes.filter((d) => !onBill.has(d.dish_id))].slice(0, ROWS);

  return (
    <>
      {/* A screen reader hears the result, not each of the rules that pass by in two seconds. */}
      <p className="say" aria-live={sentence || done ? 'polite' : 'off'} data-testid={sentence ? 'genie-sentence' : undefined}>
        {sentence ?? (done ? (working ?? summary) : ruleWords(counts[step]!).saying)}
      </p>
      <section className={`counter ${done ? 'done' : ''}`} aria-label={summary}>
        {moves && (
          <canvas
            ref={canvas}
            role="img"
            aria-label={`${total} dishes on a counter. Each rule removes the dishes that do not fit, until ${search.fitting_dishes} are left.`}
          />
        )}
        <RuleStrip counts={counts} now={done ? undefined : step} />
        {rows.length > 0 && (
          <div className={`fits ${onBill.size || asking ? 'aside' : ''}`} inert={!done}>
            <ul>
              {rows.map((dish) => {
                const picked = onBill.has(dish.dish_id);
                return (
                  <li key={dish.dish_id} className={picked ? 'pick' : ''}>
                    <FoodMark type={dish.veg_type} />
                    <span className="min-w-0 break-words">{dish.name}, {dish.place}</span>
                    <span className="fits-price">₹{dish.price}</span>
                    <span className="fits-min">{dish.eta_minutes} min</span>
                    {picked ? <span className="add">On the bill</span> : (
                      <button
                        type="button"
                        className="add link-btn"
                        aria-label={`Add to cart: ${dish.name}, ${dish.place}`}
                        disabled={addingDishId === dish.dish_id}
                        onClick={() => onAddDish(dish.dish_id)}
                      >
                        Add
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </section>
    </>
  );
}
