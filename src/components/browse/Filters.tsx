import { useChoices } from '@/components/lib/use-choices';
import { Icon } from '@/components/parts/Icon';
import type { Filters as Values, useBrowse } from './use-browse';

type FiltersProps = { city: string; values: Values; limits: ReturnType<typeof useBrowse>['limits']; onChange: (values: Values) => void };
type PickProps = { name: string; any: string; value: string | number | undefined; options: [value: string | number, words: string][]; onPick: (value: string) => void };

const Pick = ({ name, any, value, options, onPick }: PickProps) => (
  <span className="pick" data-on={value !== undefined}>
    <select aria-label={name} value={value ?? ''} onChange={(event) => onPick(event.target.value)}>
      <option value="">{any}</option>
      {options.map(([option, words]) => <option key={option} value={option}>{words}</option>)}
    </select>
    <Icon name="down" />
  </span>
);

export function Filters({ city, values, limits, onChange }: FiltersProps) {
  const { facts } = useChoices({ city });
  /** An empty choice takes the filter away. */
  const set = (part: Partial<Record<keyof Values, unknown>>) => (
    onChange(Object.fromEntries(Object.entries({ ...values, ...part }).filter(([, value]) => value !== undefined && value !== '')) as Values)
  );
  const number = (value: string) => (value ? Number(value) : undefined);
  return (
    <div className="filters">
      <input className="search" type="search" enterKeyHint="search" aria-label="Search for a dish or a kitchen" placeholder="Dish or kitchen" maxLength={80} value={values.query ?? ''} onChange={(event) => set({ query: event.target.value })} />
      <div className="chips" role="group" aria-label="Filters">
        <button type="button" className="chip" aria-pressed={values.open_only ?? false} onClick={() => set({ open_only: values.open_only ? undefined : true })}>Open now</button>
        <button type="button" className="chip" aria-pressed={values.veg_only ?? false} onClick={() => set({ veg_only: values.veg_only ? undefined : true })}>Veg</button>
        <Pick name="Cuisine" any="All cuisines" value={values.cuisine} options={(facts?.cuisines ?? []).map(({ name, kitchens }) => [name, `${name} (${kitchens})`])} onPick={(cuisine) => set({ cuisine })} />
        <Pick name="Price of a dish" any="Any price" value={values.max_price} options={limits.price.map((price) => [price, `Up to ₹${price}`])} onPick={(price) => set({ max_price: number(price) })} />
        <Pick name="Rating" any="Any rating" value={values.min_rating} options={limits.rating.map((rating) => [rating, `Rated ${rating} or more`])} onPick={(rating) => set({ min_rating: number(rating) })} />
        <Pick name="Arrival" any="Any time" value={values.max_eta_minutes} options={limits.time.map((time) => [time, `Within ${time} min`])} onPick={(time) => set({ max_eta_minutes: number(time) })} />
      </div>
    </div>
  );
}
