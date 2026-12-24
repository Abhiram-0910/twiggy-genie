'use client';

import { useChoices } from '@/components/lib/use-choices';
import { DIET_WORDS, foodName, many } from '@/components/lib/words';
import { Notice } from '@/components/order/Notices';
import { Button } from '@/components/parts/Button';
import { Wait } from '@/components/parts/Wait';
import type { Allergen, City, Diet } from '@/contract';

export type EatingRules = { diet: Diet; allergens: Allergen[]; words: string };
export const wordsOf = (words: string) => words.split(',').map((word) => word.trim()).filter(Boolean);

type RulePickerProps = { city?: City; value: EatingRules; onChange: (value: EatingRules) => void };

/** Diet and foods to avoid, with what each one means in the data. The same for an account and for a friend in a group. */
export function RulePicker({ city, value, onChange }: RulePickerProps) {
  const { facts, failed, retry } = useChoices({ city, diet: value.diet, avoid: value.allergens });
  // A food that no dish here has is still shown when it is chosen, so that it can be taken back.
  const hidden = facts ? value.allergens.filter((name) => !facts.allergens.some((row) => row.name === name)).map((name) => ({ name, dishes: 0 })) : [];
  const toggle = (name: Allergen) => onChange({
    ...value, allergens: value.allergens.includes(name) ? value.allergens.filter((food) => food !== name) : [...value.allergens, name],
  });
  return (
    <div className="stack">
      {failed && !facts && <Notice title="Food choices did not load" alert><p>Could not load diets and allergens. Please try again.</p><div className="actions"><Button className="firm" onClick={retry}>Try again</Button></div></Notice>}
      {!facts && !failed && <Wait quiet label="Looking up food choices" slowText="Still looking up food choices, one moment." />}
      {facts && <p className="lead" role="status"><b>{facts.fitting.toLocaleString('en-IN')}</b> of {many(facts.dishes, 'dish', 'dishes')}{city && ` in ${city}`} fit these rules.</p>}
      <div>
        <p className="q" id="diet">Diet</p>
        <div className="chips wrap" role="group" aria-labelledby="diet">
          {facts?.diets.map(({ name, dishes }) => (
            <button key={name} type="button" className="chip" aria-pressed={value.diet === name} onClick={() => onChange({ ...value, diet: name })}>{DIET_WORDS[name]} <small>{dishes.toLocaleString('en-IN')}</small></button>
          ))}
        </div>
      </div>
      <div>
        <p className="q" id="avoid">Never put these in my cart</p>
        <div className="chips wrap" role="group" aria-labelledby="avoid">
          {[...(facts?.allergens ?? []), ...hidden].map(({ name, dishes }) => (
            <button key={name} type="button" className="chip" aria-pressed={value.allergens.includes(name)} onClick={() => toggle(name)}>{foodName(name)} <small>in {dishes.toLocaleString('en-IN')}</small></button>
          ))}
        </div>
        <div className="f" style={{ maxWidth: '30rem' }}>
          <input id="words" autoCapitalize="none" enterKeyHint="done" value={value.words} placeholder=" " maxLength={200} onChange={(event) => onChange({ ...value, words: event.target.value })} />
          <label htmlFor="words">Anything else you avoid</label>
          <small>The data has no label for other foods, so I can only warn you about them.</small>
        </div>
      </div>
    </div>
  );
}
