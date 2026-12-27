import { useRef, useState } from 'react';
import { useTheDesk } from '@/components/frame/DeskProvider';
import { apiFetch } from '@/components/lib/api';
import { refusalWords } from '@/components/lib/refusal-words';
import { useWords } from '@/components/lib/use-language';
import { rupees } from '@/components/lib/words';
import { FoodMark } from '@/components/parts/FoodMark';
import { Icon } from '@/components/parts/Icon';
import { Sticker } from '@/components/parts/Sticker';
import type { Cart, DishCard as Dish } from '@/contract';
import { KitchenRequestPicker } from './KitchenRequestPicker';

export type ShownDish = Dish & { place: string; eta_minutes?: number };
type CardProps = { dish: ShownDish; onBill: boolean; busy: boolean; onAdd: () => void };

/** The sticker flies to the sheet, so it is clear where the dish went. */
function fly(from: Element | null) {
  const to = document.querySelector('.sheet');
  if (!from || !to || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const [a, b] = [from.getBoundingClientRect(), to.getBoundingClientRect()];
  const copy = document.createElement('div');
  copy.className = 'fly';
  copy.append(from.querySelector('svg')!.cloneNode(true));
  document.body.append(copy);
  const at = (x: number, y: number, scale: number) => `translate(${x}px, ${y}px) scale(${scale})`;
  copy.animate(
    [{ transform: at(a.x + a.width / 2 - 40, a.y + a.height / 2 - 40, 1.2) }, { transform: at(b.x + 40, b.y + 60, .5), opacity: .4 }],
    { duration: 420, easing: 'cubic-bezier(.5, 0, .2, 1)' },
  ).finished.finally(() => copy.remove());
}

export function DishCard({ dish, onBill, busy, onAdd }: CardProps) {
  const { cart, hand } = useTheDesk();
  const pic = useRef<HTMLDivElement>(null);
  const t = useWords();
  const [pending, setPending] = useState<string[]>([]);
  const cartLine = cart.cart?.items.find((item) => item.dish_id === dish.dish_id);
  const requests = cartLine ? (cartLine.kitchen_requests ?? []).map((r) => r.text) : pending;
  const time = dish.eta_minutes ? t('{minutes} min', { minutes: dish.eta_minutes }) : t('{minutes} min to cook', { minutes: dish.prep_minutes });

  async function changeRequests(next: string[]): Promise<string | null> {
    if (!cartLine) {
      setPending(next);
      return null;
    }
    const res = await apiFetch<Cart>('/api/cart', {
      method: 'PATCH',
      body: JSON.stringify({ dish_id: dish.dish_id, quantity: cartLine.quantity, kitchen_requests: next }),
    });
    if (!res.ok) return refusalWords(res.refusal, t);
    cart.hear(res);
    await hand.lookAgain();
    return null;
  }

  async function handleAdd() {
    if (busy) return;
    fly(pic.current);
    if (!cartLine && pending.length > 0) {
      const res = await apiFetch<Cart>('/api/cart', {
        method: 'POST',
        body: JSON.stringify({ dish_id: dish.dish_id, quantity: 1, kitchen_requests: pending }),
      });
      if (res.ok) {
        cart.hear(res);
        await hand.lookAgain();
        return;
      }
    }
    onAdd();
  }

  return (
    <article className={`card ${onBill ? 'in' : ''}`}>
      <div className="pic" ref={pic}><Sticker dish={dish.name} /></div>
      <div className="txt">
        <b className="big">{dish.name}</b>
        <small className="place"><FoodMark type={dish.veg_type} />{dish.place}</small>
        <small className="facts">{rupees(dish.price)}, {time}</small>
      </div>
      <div className="row">
        <span>{rupees(dish.price)}<br /><small className="soft">{time}</small></span>
        <div className="row-actions">
          <KitchenRequestPicker dishName={dish.name} requests={requests} compact disabled={busy} onChange={changeRequests} />
          <button
            type="button" className={`add ${onBill ? 'in' : ''}`} aria-busy={busy || undefined}
            aria-label={t(onBill ? '{dish} is on the bill, add one more' : 'Put {dish} on the bill', { dish: dish.name })}
            onClick={() => void handleAdd()}
          ><Icon name={busy ? 'half' : onBill ? 'check' : 'plus'} /></button>
        </div>
      </div>
    </article>
  );
}
