import type { Order } from '@/contract';
import { plain } from './plain';

/** Orders that can still be cancelled, by the label that the question shows. */
export type OpenOrder = { order_id: string; label: string };

const CANCELS = /\b(?:cancel\w*|call off|undo (?:the|my|that) order|(?:stop|drop|scrap|forget) (?:the|my|that|this) order|order (?:rok|band|radd|mat)|radd|raddu)\b|रद्द|कैंसल|कैंसिल|కాన్సిల్|క్యాన్సిల్|రద్దు/u;
const NEWEST = /\b(?:last|latest|newest|recent|just (?:now|placed|ordered)|pichh?l[aie]|a+khir[iy]|abhi (?:wal[aie]|kiya)|chivari|ippudu)\b|पिछल|आखिर|आख़िर|अभी वाल|చివరి|ఇప్పుడు/u;
const OLDEST = /\b(?:first|oldest|older|earlier|pehl[aie]|purana|modati|mundu)\b|पहल|पुरान|మొదటి|పాత/u;
const EVERY = /\b(?:all|both|every|everything|dono|sab|sabhi|saare|rendu|anni)\b|दोनों|सभी|सारे|రెండు|రెండూ|అన్ని/u;
export const wantsEvery = (message: string) => EVERY.test(plain(message));
/** Is this about orders that are placed already? */
export const speaksOfCancelling = (message: string) => CANCELS.test(plain(message));
/** Words of a dish or a kitchen that point to it. "Masala" or "special" stand in too many names, and those two orders are asked about then. */
const wordsOf = (name: string) => plain(name).split(/[^\p{L}\p{M}\p{N}]+/u).filter((word) => word.length > 3 && !/^\d+$/.test(word));

/** Newest first. Two orders with the same kitchen and total get the time, so that no two labels are the same. */
export function openOrders(orders: Order[]): OpenOrder[] {
  const time = (order: Order, second?: '2-digit') => new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit', second }).format(new Date(order.placed_at));
  const open = orders.filter(({ can_cancel }) => can_cancel);
  const labels = [(order: Order) => `${order.restaurant.name}, ₹${order.total}`, (order: Order) => `${order.restaurant.name}, ₹${order.total}, ${time(order)}`, (order: Order) => `${order.restaurant.name}, ₹${order.total}, ${time(order, '2-digit')}`,
    (order: Order) => `${order.restaurant.name}, ₹${order.total}, ${order.order_id.slice(-6)}`];
  const label = labels.find((make) => new Set(open.map(make)).size === open.length) ?? labels[3]!;
  return open.map((order) => ({ order_id: order.order_id, label: label(order) }));
}

/** "Cancel the paneer one, 272": the dish, the kitchen and the total only point to an order, so they are no wish and no limit. Each is taken out once. */
export function withoutOrders(message: string, orders: Order[]): string {
  const names = orders.filter(({ can_cancel }) => can_cancel).flatMap(({ restaurant, items, total }) => [restaurant.name, ...items.map(({ name }) => name), ...items.flatMap(({ name }) => wordsOf(name)), `₹? ?${total}`]);
  return [...new Set(names)].sort((a, b) => b.length - a.length)
    .reduce((text, name) => text.replace(new RegExp(`(?<![\\p{L}\\p{N}])${name.startsWith('₹?') ? name : name.replace(/[^\p{L}\p{N} ]/gu, '.')}(?![\\p{L}\\p{N}])`, 'iu'), ' '), message);
}

/**
 * The order that this message wants cancelled, or `null` when it does not say which. The model never decides that.
 * `asked`: the last answer asked it, so a label or a "yes" to the only one is enough without the word "cancel".
 */
export function whichOrder(message: string, orders: Order[], asked: OpenOrder[] | undefined, saysYes: boolean): string | null {
  const text = plain(message);
  const open = orders.filter(({ can_cancel }) => can_cancel);
  const chosen = asked?.filter(({ label }) => text.includes(plain(label))) ?? [];
  if (chosen.length === 1) return open.find(({ order_id }) => order_id === chosen[0]!.order_id)?.order_id ?? null;
  if (saysYes) return open.length === 1 ? open[0]!.order_id : null;
  if (!CANCELS.test(text) && !asked) return null;
  const numbers = (text.match(/\d+(?:\.\d+)?/g) ?? []).map(Number);
  const has = (names: string[]) => names.flatMap(wordsOf).some((word) => text.includes(word));
  const byId = open.filter(({ order_id }) => message.includes(order_id));
  const byKitchen = open.filter(({ restaurant }) => text.includes(plain(restaurant.name)));
  const byWords = open.filter(({ restaurant, items }) => has([restaurant.name, ...items.map(({ name }) => name)]));
  const byTotal = open.filter(({ total }) => numbers.includes(total));
  const both = byWords.filter((order) => byTotal.includes(order));
  const meant = [byId, byKitchen, both, byTotal, byWords].find((found) => found.length) ?? [];
  if (meant.length === 1) return meant[0]!.order_id;
  const among = meant.length ? meant : open;
  if (EVERY.test(text) || (CANCELS.test(text) && among.length === 1 && open.length === 1) || NEWEST.test(text)) return among[0]?.order_id ?? null;
  return OLDEST.test(text) ? among.at(-1)?.order_id ?? null : null;
}
