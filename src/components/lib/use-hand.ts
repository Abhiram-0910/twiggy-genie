'use client';

import { useCallback, useState } from 'react';
import type { AskedFor, Cart, ChatRules, Order, Receipt, Suggestions } from '@/contract';
import { refusalWords } from './refusal-words';
import type { LiveBill } from './till-state';
import type { CartDesk, PickedDish } from './use-cart';
import { rupees } from './words';

type Options = {
  cart: CartDesk;
  asked: AskedFor | null;
  limits: ChatRules['limits'];
  bill: LiveBill | null;
  /** The receipt of the chat that is open right now, also when the bill in the sheet was made by hand. */
  chatReceiptId: string | null;
  /** The cart was changed after this receipt, so its yes is dead for good. */
  onEdited: (receiptId: string) => void;
  onPlaced: (order: Order, receipt: Receipt | null) => void;
};
const withoutLabel = (name: string) => name.replace(/ \(Friend \d+\)$/, '');

/** Everything a person does without Genie: add, change, look at the bill again, say yes. Each change brings a new bill at once. */
export function useHand({ cart, asked, limits, bill, chatReceiptId, onEdited, onPlaced }: Options) {
  /** The bill from before stays in the sheet, muted, until the new one is there. */
  const [held, setHeld] = useState<LiveBill | null>(null);
  /** What happened, in the place of Genie's sentence, which is no longer true. */
  const [says, setSays] = useState<string | null>(null);
  /** How many dishes were on the bill that the price limit was named for. */
  const [portions, setPortions] = useState<number | null>(null);

  const rules = {
    ...(asked?.diet && { diet: asked.diet }),
    ...(asked && asked.allergens.length + asked.unlabelled_allergies.length > 0 && { exclude_allergens: [...asked.allergens, ...asked.unlabelled_allergies] }),
  };
  const begin = () => {
    setHeld(bill);
    if (chatReceiptId) onEdited(chatReceiptId);
    if (bill?.from === 'chat') setPortions(bill.receipt.items.reduce((sum, { quantity }) => sum + quantity, 0));
  };
  /** As on the server: a price limit was for a smaller order and ends when somebody takes more. */
  async function newBill(now: Cart | null) {
    if (!now?.items.length) return setHeld(null);
    const keepsPrice = limits.max_total !== undefined && portions !== null && now.item_count <= portions;
    const res = await cart.check({
      ...rules, ...(keepsPrice && { max_total: limits.max_total }), ...(limits.max_eta_minutes !== undefined && { max_eta_minutes: limits.max_eta_minutes }),
    });
    setHeld(null);
    return res;
  }

  /** True when the dish is in the cart. */
  async function add(dish: PickedDish, { quantity = 1, replace = false, bill: withBill = true } = {}) {
    begin();
    const res = await cart.add(dish, { quantity, replace, rules });
    setSays(res.ok ? `${dish.name} is in your cart. The bill is new, so please look at it again.` : null);
    if (res.ok && withBill) await newBill(res);
    else setHeld(null);
    return res.ok;
  }

  async function change({ dish_id, name }: PickedDish, quantity: number, { bill: withBill = true } = {}) {
    // shortcut: a tap while the last one is on its way is dropped, queue them when the network is slow for many
    if (cart.busy) return;
    begin();
    const res = await cart.change(dish_id, quantity);
    if (!res.ok) return setHeld(null);
    setSays(quantity ? `${quantity} ${name} now, ${rupees(res.total)} in all. The bill is new, so please look at it again.` : `${name} is off the bill.`);
    if (withBill) await newBill(res);
    else setHeld(null);
  }

  const lookAgain = () => {
    begin();
    return newBill(cart.cart);
  };

  async function yes(confirmationId: string, receipt: Receipt | null) {
    const order = await cart.confirm(confirmationId);
    if (!order) return;
    setSays(`Done. One order is placed, ${rupees(order.total)}.`);
    onPlaced(order, receipt);
  }

  /** The dishes of an old order, each through the rules of today. Says what is not possible and why. */
  async function again(items: Order['items']): Promise<{ added: number; missing: string[] }> {
    const missing: string[] = [];
    let now: Cart | null = null;
    begin();
    for (const { dish_id, name, quantity } of items) {
      const res = await cart.add({ dish_id, name: withoutLabel(name) }, { quantity, replace: !now, rules });
      if (res.ok) now = res;
      else missing.push(`${withoutLabel(name)}: ${refusalWords(res.refusal)}`);
    }
    cart.dismiss();
    setSays(now ? ['Your order from before, with the prices and rules of today.', ...missing].join('\n') : null);
    await newBill(now);
    return { added: now?.items.length ?? 0, missing };
  }
  const usual = ({ dish, quantity }: Suggestions['usual'][number]) => again([{ ...dish, quantity, unit_price: dish.price }]);

  const forget = useCallback(() => {
    setSays(null);
    setPortions(null);
  }, []);
  return { held, says, setSays, add, change, lookAgain, yes, again, usual, forget };
}
export type Hand = ReturnType<typeof useHand>;
