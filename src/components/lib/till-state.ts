import type { Cart, ChatReceipt, GenieMessage, Preview } from '@/contract';

export type LiveBill = { id: string; expires_at: string; receipt: Preview['receipt']; from: 'chat' | 'hand' };

/** Lines of friends carry their label in the name. Only the friend can change them. */
export const isFriendLine = (name: string) => / \(Friend \d+\)$/.test(name);
const linesOf = (items: Cart['items']) => items.map(({ dish_id, name, quantity, unit_price }) => [dish_id, name, quantity, unit_price].join(':')).sort().join();
const has = ({ parts }: GenieMessage, ...types: string[]) => parts.some(({ type }) => types.includes(type));

function openReceipt(message: GenieMessage | undefined): ChatReceipt | null {
  if (message?.role !== 'assistant') return null;
  const at = message.parts.findLastIndex(({ type }) => type === 'data-receipt');
  const part = message.parts[at];
  if (part?.type !== 'data-receipt') return null;
  // The last look at the bill was refused, so the server has forgotten the one before it.
  const refused = message.parts.findLast((p) => p.type === 'data-step' && p.data.tool === 'preview_order' && p.data.state !== 'running');
  if (refused?.type === 'data-step' && refused.data.state === 'refused') return null;
  const outdated = message.parts.some((p) => p.type === 'data-error' && p.data.code === 'RECEIPT_OUTDATED');
  return outdated || message.parts.slice(at).some(({ type }) => type === 'data-order') ? null : part.data;
}

/**
 * The bill of the chat that a yes can still order. Only the newest answer counts, as on the server. While Genie works on
 * the next message the bill stays in the till, until that answer brings something that ends it.
 */
export function chatBill(messages: GenieMessage[], isBusy: boolean): ChatReceipt | null {
  const newest = messages.at(-1);
  const own = openReceipt(newest);
  if (own || !isBusy || !newest) return own;
  if (newest.role === 'user') return openReceipt(messages.at(-2));
  return has(newest, 'data-question', 'data-order', 'data-error') ? null : openReceipt(messages.at(-3));
}

type Facts = {
  messages: GenieMessage[];
  isBusy: boolean;
  nowMs: number;
  preview: Preview | null;
  cart: Cart | null;
  /** The receipt after which the user changed the cart by hand. The server counts each change, so its yes is dead for good. */
  editedId: string | null;
};

/** The bill in the till, or null when the till shows the cart. `gone` says why a bill was taken away without the user doing it. */
export function billInTill(facts: Facts): { bill: LiveBill | null; gone: 'expired' | 'changed' | null } {
  const { messages, isBusy, nowMs, preview, cart, editedId } = facts;
  const chat = chatBill(messages, isBusy);
  const bill: LiveBill | null = preview
    ? { id: preview.confirmation_id, expires_at: preview.expires_at, receipt: preview.receipt, from: 'hand' }
    : chat && chat.receipt_id !== editedId
      ? { id: chat.receipt_id, expires_at: chat.expires_at, receipt: chat.receipt, from: 'chat' }
      : null;
  if (!bill) return { bill, gone: null };
  // While Genie works an empty cart can also mean that his order has just gone through.
  if (cart && (cart.items.length || !isBusy) && linesOf(cart.items) !== linesOf(bill.receipt.items)) return { bill: null, gone: isBusy ? null : 'changed' };
  return new Date(bill.expires_at).getTime() <= nowMs ? { bill: null, gone: 'expired' } : { bill, gone: null };
}
