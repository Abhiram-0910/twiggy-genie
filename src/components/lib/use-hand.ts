'use client';

import { useCallback, useState } from 'react';
import type { AskedFor, Cart, ChatRules, Order, Receipt, Suggestions } from '@/contract';
import { refusalWords } from './refusal-words';
import { isFriendLine, type LiveBill } from './till-state';
import type { CartDesk, PickedDish } from './use-cart';
import { rupees, withoutLabel } from './words';

type Options = {
  cart: CartDesk;
  asked: AskedFor | null;
  limits: ChatRules['limits'];
  bill: LiveBill | null;
  /** The receipt of the chat that is open right now, also when the bill in the sheet was made by hand. */
  chatReceiptId: string | null;
  /** The cart was changed after this receipt, so its yes is dead for good. */
  onEdited: (receiptId: string) => void;
  /** The cart has changed. A group shows the same dishes and has to follow. */
  onCart: () => void;
  onPlaced: (order: Order, receipt: Receipt | null) => void;
};

export const ownLines = (cart: Cart | null) => (cart?.items ?? []).filter(({ name }) => !isFriendLine(name));

/** Everything a person does without Genie: add, change, look at the bill again, say yes. Each change brings a new bill at once. */
export function useHand({ cart, asked, limits, bill, chatReceiptId, onEdited, onCart, onPlaced }: Options) {
  /** The bill from before stays in the sheet, muted, until the new one is there. */
  const [held, setHeld] = useState<LiveBill | null>(null);
  /** What happened, in the place of Genie's sentence, which is no longer true. */
  const [says, setSays] = useState<string | null>(null);
  /** How many dishes were on the bill that the price limit was named for. */
  const [counted, setCounted] = useState<number | null>(null);
  const portions = bill?.from === 'chat' ? bill.receipt.items.reduce((sum, { quantity }) => sum + quantity, 0) : counted;

  const rules = {
    ...(asked?.diet && { diet: asked.diet }),
    ...(asked && asked.allergens.length + asked.unlabelled_allergies.length > 0 && { exclude_allergens: [...asked.allergens, ...asked.unlabelled_allergies] }),
  };
  const begin = () => {
    setHeld(bill);
    if (chatReceiptId) onEdited(chatReceiptId);
    setCounted(portions);
  };
  /** As on the server: a price limit was for a smaller order and ends when somebody takes more, unless it was for the whole order. */
  async function newBill(now: Cart | null) {
    if (!now?.items.length) return setHeld(null);
    const keepsPrice = limits.max_total !== undefined && (limits.whole_order || portions === null || now.item_count <= portions);
    const res = await cart.check({
      ...rules, ...(keepsPrice && { max_total: limits.max_total }), ...(limits.max_eta_minutes !== undefined && { max_eta_minutes: limits.max_eta_minutes }),
    });
    if (res.ok && keepsPrice) setCounted(portions ?? now.item_count);
    setHeld(null);
    return res;
  }

  /** True when the dish is in the cart. */
  async function add(dish: PickedDish, { quantity = 1, replace = false, bill: withBill = true } = {}) {
    begin();
    const res = await cart.add(dish, { quantity, replace, rules });
    setSays(res.ok ? `${dish.name} is in your cart. The bill is new, so please look at it again.` : null);
    if (res.ok) onCart();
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
    onCart();
    // Number and total come from the cart that the server answered with, as the bill does.
    const now = res.items.find((line) => line.dish_id === dish_id && !isFriendLine(line.name))?.quantity;
    setSays(now ? `${now} ${name} now, ${rupees(res.total)} in all. The bill is new, so please look at it again.` : `${name} is off the bill.`);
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

  /**
   * The dishes of an old order instead of the user's own ones in the cart, each through the rules of today. Says what is not
   * possible and why. The caller asks first when the cart holds something.
   */
  async function again(items: Order['items']): Promise<{ added: number; missing: string[] }> {
    const missing: string[] = [];
    let now: Cart | null = null;
    const own = ownLines(cart.cart);
    // In a group order two people may have had the same dish.
    const wanted = new Map<string, { name: string; quantity: number }>();
    for (const { dish_id, name, quantity } of items) wanted.set(dish_id, { name: withoutLabel(name), quantity: quantity + (wanted.get(dish_id)?.quantity ?? 0) });
    begin();
    for (const [dish_id, { name, quantity }] of wanted) {
      // Adding would count on top of what is there.
      const res: Awaited<ReturnType<CartDesk['change']>> = own.some((line) => line.dish_id === dish_id) ? await cart.change(dish_id, quantity) : await cart.add({ dish_id, name }, { quantity, replace: !now, rules });
      if (res.ok) now = res;
      else missing.push(`${name}: ${refusalWords(res.refusal)}`);
    }
    for (const { dish_id } of own) {
      if (!now || wanted.has(dish_id) || !now.items.some((line) => line.dish_id === dish_id)) continue;
      const gone: Awaited<ReturnType<CartDesk['change']>> = await cart.change(dish_id, 0);
      if (gone.ok) now = gone;
    }
    if (now) onCart();
    cart.dismiss();
    setSays(now ? ['Your order from before, with the prices and rules of today.', ...missing].join('\n') : null);
    await newBill(now);
    return { added: now?.items.length ?? 0, missing };
  }
  const usual = ({ dish, quantity }: Suggestions['usual'][number]) => again([{ ...dish, quantity, unit_price: dish.price }]);

  const forget = useCallback(() => {
    setSays(null);
    setCounted(null);
  }, []);
  return { held, says, setSays, add, change, lookAgain, yes, again, usual, forget };
}
export type Hand = ReturnType<typeof useHand>;
