import type { Order } from '@/contract';
import { catalog } from '@/server/catalog';
import { plain } from './plain';
import { sumsIn } from './quantity';
import { isPlainOrder } from './unplaced';

/** Orders that can still be cancelled, by the label that the question shows. */
export type OpenOrder = { order_id: string; label: string };

const CANCELS = /\b(?:cancel\w*|call off|undo (?:the|my|that) order|(?:stop|drop|scrap|forget) (?:the|my|that|this) order|order (?:rok|band|radd|mat)|radd|raddu)\b|रद्द|कैंसल|कैंसिल|కాన్సిల్|క్యాన్సిల్|రద్దు/u;
/** "Don't cancel it", "cancel none". The word alone is no wish. */
const KEEPS = new RegExp([
  "\\b(?:do not|don't|dont|never|not|no need to) (?:(?:want|wish|need|like|going|to|please|ever|have) ){0,3}(?:cancel\\w*|call off)\\b", '\\bcancel\\w* (?:none|nothing|neither|no order|mat|nahi+n?|na)\\b', '\\bmat cancel\\b',
  '(?:cancel\\w*|radd(?:u)?|रद्द|कैंसल|कैंसिल) (?:मत|न|ना|नहीं)(?![\\p{L}\\p{M}])', 'मत (?:रद्द|कैंसल|कैंसिल)', '\\bradd (?:mat|nahi+n?)\\b', '\\bkoi (?:order )?cancel (?:mat|nahi)',
  '(?:cancel\\w*|raddu|కాన్సిల్|క్యాన్సిల్|రద్దు) (?:chey+(?:aku|oddu)|cheyavaddu|vaddu|oddu|చేయకు|చెయ్యకు|చేయవద్దు|చేయొద్దు|చెయ్యొద్దు|వద్దు|ఒద్దు)',
].map((words) => `(?:${words})`).join('|'), 'gu');
/** The words about time ("now", "first") say when to cancel. Only beside "order" or "one" they say which. */
const NEWEST = /\b(?:last|latest|newest|recent|just (?:placed|ordered|made)|(?:placed|ordered|made) just now|pichh?l[aie]|a+khir[iy]|abhi (?:wal[aie]|kiya)|chivari|ippudu (?:pettina|chesina|ichina))\b|पिछल|आखिर|आख़िर|अभी वाल|చివరి|ఇప్పుడు (?:పెట్టిన|చేసిన|ఇచ్చిన)/u;
const OLDEST = /\b(?:first|oldest|older|earlier|pehl[ai]|purana|modati) (?:one|order|wal[aie])\b|\b(?:the (?:first|oldest|older|earlier)|pehl[ai]|pehle wal[aie])$|\bpehle wal[aie]\b|(?:पहल[\p{M}]*|पुरान[\p{M}]*) (?:वाल|ऑर्डर|आर्डर)|(?:మొదటి|పాత)/u;
const BOTH = /\b(?:both|dono|rendu)\b|दोनों|రెండు|రెండూ/u;
const EVERY = /\b(?:all|every|everything|sab|sabhi|saare|anni)\b|सभी|सारे|అన్ని/u;
/** He wants all orders kept, and names none that shall go. */
export const refusesCancelling = (message: string) => { const text = plain(message); return text !== text.replace(KEEPS, ' ') && !CANCELS.test(text.replace(KEEPS, ' ')); };
export const wantsEvery = (message: string) => EVERY.test(plain(message)) || BOTH.test(plain(message));
/** Is this about orders that are placed already? */
export const speaksOfCancelling = (message: string) => CANCELS.test(plain(message));
/** Words of names that people also use for other things: "nobody is at the house". The full name of a kitchen still counts. */
const EVERYDAY = new Set(['house', 'kitchen', 'corner', 'point', 'cafe', 'sweet', 'green', 'special', 'regular', 'large', 'express', 'junction']);
/** Words of a dish or a kitchen that point to it. "Masala" stands in many names, and those two orders are asked about then. */
const wordsOf = (name: string) => plain(name).split(/[^\p{L}\p{M}\p{N}]+/u).filter((word) => word.length > 3 && !/^\d+$/.test(word) && !EVERYDAY.has(word));
const DISH_WORDS = new Set(catalog.dishes.flatMap(({ name }) => wordsOf(name)));

/** Newest first. Two orders with the same kitchen and total get the time, so that no two labels are the same. */
export function openOrders(orders: Order[]): OpenOrder[] {
  const time = (order: Order, second?: '2-digit') => new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit', second }).format(new Date(order.placed_at));
  const open = orders.filter(({ can_cancel }) => can_cancel);
  const labels = [(order: Order) => `${order.restaurant.name}, ₹${order.total}`, (order: Order) => `${order.restaurant.name}, ₹${order.total}, ${time(order)}`, (order: Order) => `${order.restaurant.name}, ₹${order.total}, ${time(order, '2-digit')}`,
    (order: Order) => `${order.restaurant.name}, ₹${order.total}, ${order.order_id.slice(-6)}`];
  const label = labels.find((make) => new Set(open.map(make)).size === open.length) ?? labels[3]!;
  return open.map((order) => ({ order_id: order.order_id, label: label(order) }));
}

const OVER: Order['status'][] = ['DELIVERED', 'CANCELLED'];
/** Also what the kitchen has begun: he can still mean it, and only the server says that it is too late. */
const underWay = (orders: Order[]) => orders.filter(({ can_cancel, status }) => can_cancel || !OVER.includes(status));
const CLAUSES = /(?<=[.,;!?।\n])|(?=(?<!\p{L})(?:because|since|but|and|as (?=i |we |it )|kyunki|lekin|aur|क्योंकि|लेकिन|और|endukante|ఎందుకంటే|కానీ)(?!\p{L}))/iu;
/** Words that people say beside the order that shall go. */
const BESIDE = /\b(?:ordered|placed|wrong|mistake(?:nly)?|accident\w*|immediately|right away|(?:changed|change) my mind|no longer|not needed|any ?more)\b/giu;

/**
 * "Cancel the paneer one, 272": the dish, the kitchen and the total only point to an order, so they are no wish and no limit. A dish is
 * taken out only where nothing else is said about it: in "cancel my order, paneer makes me ill" it stays.
 */
export function withoutOrders(message: string, orders: Order[]): string {
  const open = underWay(orders);
  const take = (from: string, names: string[]) => [...new Set(names)].sort((a, b) => b.length - a.length)
    .reduce((text, name) => text.replace(new RegExp(`(?<![\\p{L}\\p{N}])${name.startsWith('₹?') ? name : name.replace(/[^\p{L}\p{N} ]/gu, '.')}(?![\\p{L}\\p{N}])`, 'iu'), ' '), from);
  const dishes = open.flatMap(({ items }) => items.flatMap(({ name }) => [name, ...wordsOf(name)]));
  return take(message, open.flatMap(({ restaurant, total }) => [restaurant.name, `₹? ?${total}`])).split(CLAUSES).map((part) => {
    const rest = take(part, dishes);
    return isPlainOrder(rest.replace(new RegExp(CANCELS.source, 'giu'), ' ').replace(BESIDE, ' ')) ? rest : part;
  }).join('');
}

/** The orders that the words point to, by the clearest sign that fits any. */
function pointedAt(message: string, orders: Order[]): Order[] {
  const text = plain(message);
  const said = text.split(/[^\p{L}\p{M}\p{N}]+/u);
  const numbers = (text.match(/\d+(?:\.\d+)?/g) ?? []).map(Number);
  const byWords = orders.filter(({ restaurant, items }) => [restaurant.name, ...items.map(({ name }) => name)].flatMap(wordsOf).some((word) => said.some((one) => one.startsWith(word))));
  const byTotal = orders.filter(({ total }) => numbers.includes(total));
  return [
    orders.filter(({ order_id }) => message.includes(order_id)), orders.filter(({ restaurant }) => text.includes(plain(restaurant.name))),
    byWords.filter((order) => byTotal.includes(order)), byTotal, orders.filter(({ restaurant }) => text.includes(plain(restaurant.name).replace(/ \d+$/, ''))), byWords,
  ].find((found) => found.length) ?? [];
}

/**
 * The order that this message wants cancelled, or `null` when it does not say which. The model never decides that. It may be one that can
 * no longer be cancelled: then the server says so, and no other order goes in its place.
 * `asked`: the last answer asked it, so a label or a "yes" to the only one is enough without the word "cancel".
 */
export function whichOrder(message: string, orders: Order[], asked: OpenOrder[] | undefined, saysYes: boolean): string | null {
  const text = plain(message);
  if (text !== text.replace(KEEPS, ' ')) return null;
  const open = orders.filter(({ can_cancel }) => can_cancel);
  const onTheirWay = underWay(orders);
  const chosen = asked?.filter(({ label }) => text.includes(plain(label))) ?? [];
  if (chosen.length === 1) return chosen[0]!.order_id;
  if (saysYes) return asked ? (asked.length === 1 ? asked[0]!.order_id : null) : open.length === 1 ? open[0]!.order_id : null;
  if (!CANCELS.test(text) && !asked) return null;
  const meant = pointedAt(message, open);
  if (meant.length === 1) return meant[0]!.order_id;
  if (!meant.length) {
    const [late] = pointedAt(message, onTheirWay);
    if (late) return late.order_id;
    // He names a dish or a total that no order of his has.
    if (text.split(/[^\p{L}\p{N}]+/u).some((word) => DISH_WORDS.has(word) || DISH_WORDS.has(word.replace(/s$/, ''))) || sumsIn(text).length) return null;
  }
  const among = meant.length ? meant : open;
  if (BOTH.test(text)) return among.length > 2 ? null : among[0]?.order_id ?? null;
  if (EVERY.test(text) || NEWEST.test(text)) return among[0]?.order_id ?? null;
  if (OLDEST.test(text)) return (meant.length ? meant : onTheirWay).at(-1)?.order_id ?? null;
  return CANCELS.test(text) && onTheirWay.length === 1 ? open[0]?.order_id ?? null : null;
}
