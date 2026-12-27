'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useTheDesk } from '@/components/frame/DeskProvider';
import { apiFetch } from '@/components/lib/api';
import { refusalWords } from '@/components/lib/refusal-words';
import { nameWords } from '@/components/lib/rule-words';
import { isFriendLine } from '@/components/lib/till-state';
import { useWords } from '@/components/lib/use-language';
import { many, rupees } from '@/components/lib/words';
import { CartProblems, Notice } from '@/components/order/Notices';
import { Button } from '@/components/parts/Button';
import { Icon } from '@/components/parts/Icon';
import { Wait } from '@/components/parts/Wait';
import { type Cart, KITCHEN_RECORD_FROM, type KitchenRecord } from '@/contract';
import { MenuRows } from './MenuRows';
import { useOwnMenu } from './use-own-menu';

/** The menu of one kitchen. A dish goes into the same cart that Genie uses, through the same rules. */
export function MenuSheet({ restaurantId }: { restaurantId: string }) {
  const { cart, hand } = useTheDesk();
  const t = useWords();
  const { menu, problem, reload } = useOwnMenu(restaurantId);
  const router = useRouter();
  const [pending, setPending] = useState<Record<string, string[]>>({});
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
  const record = (restaurant as { kitchen_record?: KitchenRecord | null }).kitchen_record
    ?? (menu as { kitchen_record?: KitchenRecord | null }).kitchen_record;
  const allowed = dishes.filter((dish) => dish.allowed).length;
  const requestsByDish = {
    ...pending,
    ...Object.fromEntries(own.map(({ dish_id, kitchen_requests }) => [dish_id, (kitchen_requests ?? []).map((r) => r.text)])),
  };
  async function change({ dish_id, name }: { dish_id: string; name: string }, quantity: number) {
    const count = own.find((line) => line.dish_id === dish_id)?.quantity ?? 0;
    if (count === 0) {
      const reqs = pending[dish_id] ?? [];
      if (reqs.length > 0) {
        const res = await apiFetch<Cart>('/api/cart', {
          method: 'POST',
          body: JSON.stringify({ dish_id, quantity: 1, kitchen_requests: reqs }),
        });
        if (res.ok) { cart.hear(res); return; }
      }
      void hand.add({ dish_id, name }, { bill: false });
    } else {
      void hand.change({ dish_id, name }, quantity, { bill: false });
    }
  }
  async function changeRequests(dish: { dish_id: string }, next: string[]): Promise<string | null> {
    const line = own.find((l) => l.dish_id === dish.dish_id);
    if (!line) {
      setPending((prev) => ({ ...prev, [dish.dish_id]: next }));
      return null;
    }
    const res = await apiFetch<Cart>('/api/cart', {
      method: 'PATCH',
      body: JSON.stringify({ dish_id: line.dish_id, quantity: line.quantity, kitchen_requests: next }),
    });
    if (!res.ok) return refusalWords(res.refusal);
    cart.hear(res);
    return null;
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
      {restaurant.name_note && <p className="honest-note">{nameWords(restaurant.name_note, t)}</p>}
      {record && record.answered_deliveries >= KITCHEN_RECORD_FROM && (
        <p className="soft kitchen-record">
          {t('Demo record across {orders} answered orders: {right} of {dishes} dishes right, {kept} of {requests} requests kept.', {
            orders: record.answered_deliveries,
            right: record.dishes_right,
            dishes: record.dishes,
            kept: record.requests_kept,
            requests: record.requests,
          })}
        </p>
      )}
      <CartProblems />
      <div className="scroll">
        <MenuRows dishes={dishes} counts={Object.fromEntries(own.map(({ dish_id, quantity }) => [dish_id, quantity]))} busyId={cart.busy?.dishId} onChange={restaurant.is_open ? (d, q) => void change(d, q) : null} requestsByDish={requestsByDish} onRequests={restaurant.is_open ? changeRequests : undefined} />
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
