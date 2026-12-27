import { KitchenRequestPicker } from '@/components/order/KitchenRequestPicker';
import { plain, rupees } from '@/components/lib/words';
import { Button } from '@/components/parts/Button';
import { FoodMark } from '@/components/parts/FoodMark';
import { Icon } from '@/components/parts/Icon';
import { QtyStepper } from '@/components/parts/QtyStepper';
import { Sticker } from '@/components/parts/Sticker';
import type { Menu } from '@/contract';

type MenuDish = Menu['dishes'][number];
type MenuRowsProps = {
  dishes: MenuDish[];
  /** How many of a dish are in the cart. */
  counts: Record<string, number>;
  busyId?: string;
  /** Null while nothing can be ordered here, for example when the kitchen is closed. */
  onChange: ((dish: MenuDish, quantity: number) => void) | null;
  requestsByDish?: Record<string, string[]>;
  onRequests?: (dish: MenuDish, next: string[]) => Promise<string | null | void>;
  /** Whose rules take a dish off the menu, for a friend who has no profile. */
  blocked?: string;
};

const facts = ({ price, prep_minutes, spice_level, allergens }: MenuDish) => (
  `${rupees(price)}, ${prep_minutes} min to cook${spice_level ? `, spice ${spice_level} of 5` : ', not spicy'}${allergens.length ? `, has ${allergens.map(plain).join(', ')}` : ''}`
);

/** Every dish of a kitchen. What this person may not have stands at the end, with the reason. */
export function MenuRows({ dishes, counts, busyId, onChange, requestsByDish, onRequests, blocked = 'Not for you' }: MenuRowsProps) {
  const sorted = [...dishes].sort((a, b) => Number(b.allowed) - Number(a.allowed) || b.rating - a.rating || a.price - b.price);
  return sorted.map((dish) => {
    const count = counts[dish.dish_id] ?? 0;
    return (
      <div key={dish.dish_id} className={`d ${dish.allowed ? '' : 'no'}`}>
        <div className="pic"><Sticker dish={dish.name} /></div>
        <div>
          <b><FoodMark type={dish.veg_type} />{dish.name}</b>
          <p>{dish.allowed ? facts(dish) : `${rupees(dish.price)}. ${plain(dish.why).replace(/^Not for you/, blocked)}`}</p>
          {dish.allowed && onChange && onRequests && (
            <KitchenRequestPicker
              dishName={dish.name}
              requests={requestsByDish?.[dish.dish_id] ?? []}
              disabled={busyId !== undefined}
              onChange={(next) => onRequests(dish, next)}
            />
          )}
        </div>
        {dish.allowed && onChange && (count > 0
          ? <QtyStepper dish={dish.name} quantity={count} disabled={busyId !== undefined} onChange={(quantity) => onChange(dish, quantity)} />
          : <Button className="round" aria-label={`Add ${dish.name}`} busy={busyId === dish.dish_id} onClick={() => onChange(dish, 1)}><Icon name="plus" /></Button>)}
      </div>
    );
  });
}
