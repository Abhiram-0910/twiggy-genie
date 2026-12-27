import { useTheDesk } from '@/components/frame/DeskProvider';
import { apiFetch } from '@/components/lib/api';
import { refusalWords } from '@/components/lib/refusal-words';
import { useWords } from '@/components/lib/use-language';
import { rupees } from '@/components/lib/words';
import { Button } from '@/components/parts/Button';
import { Roll } from '@/components/parts/Roll';
import type { Cart, Line } from '@/contract';
import { Lines } from './Lines';

/** A cart without a bill: something is in it, and nothing is checked yet. */
export function CartSheet({ cart }: { cart: Cart }) {
  const { cart: desk, hand, chat, group } = useTheDesk();
  const t = useWords();

  async function updateRequests(line: Line, next: string[]): Promise<string | null> {
    const res = await apiFetch<Cart>('/api/cart', {
      method: 'PATCH',
      body: JSON.stringify({ dish_id: line.dish_id, quantity: line.quantity, kitchen_requests: next }),
    });
    if (!res.ok) return refusalWords(res.refusal, t);
    desk.hear(res);
    return null;
  }

  return (
    <div className="part">
      <div className="sheet-scroll">
        <h2>{cart.restaurant?.name}</h2>
        <p className="soft">{t('In your cart, not checked yet')}</p>
        <Lines
          items={cart.items}
          people={group.group?.total === cart.total ? group.group.people : null}
          busy={desk.busy !== null || chat.isBusy}
          onChange={(line, quantity) => void hand.change(line, quantity)}
          onRequests={updateRequests}
        />
        <div className="total"><span>{t('Total, dishes only')}</span><Roll big>{rupees(cart.total)}</Roll></div>
      </div>
      <div className="foot">
        <div className="low-bar">
          <div className="low-only low-meta"><div className="low-total"><Roll>{rupees(cart.total)}</Roll></div></div>
          <Button className="firm wide" busy={desk.busy?.what === 'check'} disabled={chat.isBusy} onClick={() => void hand.lookAgain()}>{t('Show the bill')}</Button>
        </div>
      </div>
    </div>
  );
}
