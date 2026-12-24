import type { Desk } from '@/components/lib/use-desk';
import type { LiveBill } from '@/components/lib/till-state';
import type { Order } from '@/contract';

export type OrderView = {
  state: 'ask' | 'work' | 'talk' | 'fit' | 'over' | 'placed';
  sheet: 'rules' | 'cart' | 'bill' | 'order';
  bill: LiveBill | null;
  /** A new bill is on its way. The old one is still shown, without its yes. */
  checking: boolean;
  order: Order | null;
};

/** What the order page shows now, worked out from the facts of the desk. */
export function orderView({ cart, hand, bill: live, gone, orders, turns, chat }: Desk): OrderView {
  const answer = turns.at(-1)?.answer;
  const bill = live ?? hand.held;
  const checking = !live && Boolean(hand.held);
  const filled = Boolean(cart.cart?.items.length);
  const order = !bill && !filled && orders.inTill ? orders.orders[orders.inTill] ?? null : null;
  const asksAgain = Boolean(cart.second) || (live?.from === 'chat' && answer?.questions.at(-1)?.kind === 'second_yes');
  const sheet = bill ? 'bill' : order ? 'order' : filled ? 'cart' : 'rules';
  const base = { sheet, bill, checking, order } as const;
  if (bill) return { ...base, state: asksAgain ? 'over' : 'fit' };
  if (order) return { ...base, state: 'placed' };
  if (chat.isBusy && !answer?.settled) return { ...base, sheet: 'rules', state: 'work' };
  // A bill that went away or a refusal needs its reason on the stage, also before the first message.
  const news = (gone && filled) || cart.refusal || cart.swap;
  if (turns.length || chat.error || hand.says !== null || news) return { ...base, state: filled ? 'fit' : 'talk' };
  return { ...base, state: 'ask' };
}
