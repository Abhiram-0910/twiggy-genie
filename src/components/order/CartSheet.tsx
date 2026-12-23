import { useTheDesk } from '@/components/frame/DeskProvider';
import { rupees } from '@/components/lib/words';
import { Button } from '@/components/parts/Button';
import { Roll } from '@/components/parts/Roll';
import type { Cart } from '@/contract';
import { Lines } from './Lines';

/** A cart without a bill: something is in it, and nothing is checked yet. */
export function CartSheet({ cart }: { cart: Cart }) {
  const { cart: desk, hand, chat, group } = useTheDesk();
  return (
    <div className="part">
      <h2>{cart.restaurant?.name}</h2>
      <p className="soft">In your cart, not checked yet</p>
      <Lines items={cart.items} people={group.group?.total === cart.total ? group.group.people : null} busy={desk.busy !== null || chat.isBusy} onChange={(line, quantity) => void hand.change(line, quantity)} />
      <div className="total"><span>Total, dishes only</span><Roll big>{rupees(cart.total)}</Roll></div>
      <div className="foot"><Button className="firm wide" busy={desk.busy?.what === 'check'} disabled={chat.isBusy} onClick={() => void hand.lookAgain()}>Show the bill</Button></div>
    </div>
  );
}
