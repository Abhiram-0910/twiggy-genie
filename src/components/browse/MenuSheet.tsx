'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTheDesk } from '@/components/frame/DeskProvider';
import { refusalWords } from '@/components/lib/refusal-words';
import { isFriendLine } from '@/components/lib/till-state';
import { many, rupees } from '@/components/lib/words';
import { CartProblems, Notice } from '@/components/order/Notices';
import { Button } from '@/components/parts/Button';
import { Icon } from '@/components/parts/Icon';
import { Wait } from '@/components/parts/Wait';
import { MenuRows } from './MenuRows';
import { useOwnMenu } from './use-own-menu';

/** The menu of one kitchen. A dish goes into the same cart that Genie uses, through the same rules. */
export function MenuSheet({ restaurantId }: { restaurantId: string }) {
  const { cart, hand } = useTheDesk();
  const { menu, problem, reload } = useOwnMenu(restaurantId);
  const router = useRouter();
  const now = cart.cart;
  const here = now?.restaurant?.restaurant_id === restaurantId;
  const own = here ? now.items.filter(({ name }) => !isFriendLine(name)) : [];
  if (!menu) {
    return (
      <div className="part">
        <Link className="btn back" href="/browse" scroll={false}><Icon name="left" />All kitchens</Link>
        {problem ? <Notice title="This menu did not open" alert><p>{refusalWords(problem)}</p><div className="actions"><Button className="firm" onClick={reload}>Try again</Button></div></Notice> : <Wait label="Opening the menu" slowText="Still opening the menu, one moment." />}
      </div>
    );
  }
  const { restaurant, dishes } = menu;
  const allowed = dishes.filter((dish) => dish.allowed).length;
  function change({ dish_id, name }: { dish_id: string; name: string }, quantity: number) {
    const count = own.find((line) => line.dish_id === dish_id)?.quantity ?? 0;
    if (count === 0) void hand.add({ dish_id, name }, { bill: false });
    else void hand.change({ dish_id, name }, quantity, { bill: false });
  }
  async function showBill() {
    router.push('/order');
    await hand.lookAgain();
  }
  return (
    <div className="part" key={restaurantId}>
      <Link className="btn back" href="/browse" scroll={false}><Icon name="left" />All kitchens</Link>
      <h2>{restaurant.name}</h2>
      <p className="soft">{restaurant.cuisine}, rated {restaurant.rating}. {restaurant.is_open ? `Open now, ${restaurant.open_hours}.` : `Closed now, open ${restaurant.open_hours}.`} {allowed} of {dishes.length} dishes fit you.</p>
      <CartProblems />
      <div className="scroll">
        <MenuRows dishes={dishes} counts={Object.fromEntries(own.map(({ dish_id, quantity }) => [dish_id, quantity]))} busyId={cart.busy?.dishId} onChange={restaurant.is_open ? change : null} />
      </div>
      {now && here && now.items.length > 0 && (
        <div className="foot bill-foot">
          <span><b>{rupees(now.total)}</b> <span className="soft">for {many(now.item_count, 'dish', 'dishes')}</span></span>
          <Button className="firm" disabled={cart.busy !== null} onClick={() => void showBill()}>Show the bill</Button>
        </div>
      )}
    </div>
  );
}
