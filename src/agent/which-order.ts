import type { Order } from '@/contract';
import { onlyKnown } from './clear-yes';
import { plain } from './plain';
import { isPlainOrder } from './unplaced';

/** Orders that can still be cancelled, by the label that the question shows. */
export type OpenOrder = { order_id: string; label: string };

const CANCELS = /\b(?:cancel\w*|call off|undo (?:the|my|that) order|(?:stop|drop|scrap|forget) (?:the|my|that|this) order|order (?:rok|band|radd|mat)|radd|raddu)\b|रद्द|कैंसल|कैंसिल|కాన్సిల్|క్యాన్సిల్|రద్దు/u;
/** "Cancel nahi hua": it did not work, which is no wish to keep the order. */
const NOT_DONE = 'hu[aie]|ho (?:rah|pa|sak|gay)|kiy[ae]|kar pa|हुआ|हुई|हुए|हो (?:रह|पा|सक|गय)|किया|कर पा';
/** "Don't cancel it", "cancel none". The word alone is no wish. */
const KEEPS = new RegExp([
  "\\b(?:do not|don't|dont|never|not|no need to) (?:(?:want|wish|need|like|going|to|please|ever|have) ){0,3}(?:cancel(?!l?ed)\\w*|call off)\\b",
  "\\b(?:do not|don't|dont|never) want (?:it|them|(?:my|the|that|this|any) (?:\\w+ )?orders?) (?:to be |to get |getting )?cancel\\w*", '\\bcancel\\w* (?:none|nothing|neither|no order)\\b', '\\bmat cancel\\b',
  `(?:cancel\\w*|raddu?|रद्द|कैंसल|कैंसिल) (?:मत|न|ना|mat|na|(?:nahi+n?|नहीं)(?! (?:${NOT_DONE})))(?![\\p{L}\\p{M}])`, 'मत (?:रद्द|कैंसल|कैंसिल)',
  '(?:cancel\\w*|raddu|కాన్సిల్|క్యాన్సిల్|రద్దు) (?:chey+(?:aku|oddu)|cheyavaddu|vaddu|oddu|చేయకు|చెయ్యకు|చేయవద్దు|చేయొద్దు|చెయ్యొద్దు|వద్దు|ఒద్దు)',
].map((words) => `(?:${words})`).join('|'), 'gu');
/** He wants all orders kept, and names none that shall go. */
export const refusesCancelling = (message: string) => { const text = plain(message); return text !== text.replace(KEEPS, ' ') && !CANCELS.test(text.replace(KEEPS, ' ')); };
/** Is this about orders that are placed already? */
export const speaksOfCancelling = (message: string) => CANCELS.test(plain(message));
/** Words of names that people also use for other things: "nobody is at the house". The full name of a kitchen still counts. */
const EVERYDAY = new Set(['house', 'kitchen', 'corner', 'point', 'cafe', 'sweet', 'green', 'special', 'regular', 'large', 'express', 'junction']);
/** Words of a dish or a kitchen that point to it. "Masala" stands in many names, and those two orders are asked about then. */
const wordsOf = (name: string) => plain(name).split(/[^\p{L}\p{M}\p{N}]+/u).filter((word) => word.length > 3 && !/^\d+$/.test(word) && !EVERYDAY.has(word));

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
const CLAUSES = /(?<=[;!?।\n]|[.,](?!\d))|(?=(?<!\p{L})(?:because|since|but|and|as (?=i |we |it )|kyunki|lekin|aur|क्योंकि|लेकिन|और|endukante|ఎందుకంటే|కానీ)(?!\p{L}))/iu;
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

const phrases = (text: string) => text.split('|').map((phrase) => plain(phrase));
/** Words that wish an order gone. "Cancelled" is none: it may be a question or a complaint. */
const GO = phrases('cancel|call off|radd|raddu|रद्द|कैंसल|कैंसिल|కాన్సిల్|క్యాన్సిల్|రద్దు');
/**
 * All that may stand beside them: politeness and "my order". No word may be added here that can spare an order, choose one or speak of
 * something else. "Can I" is missing on purpose, because that only asks.
 */
const BESIDE_GO = phrases([
  "please|pls|plz|kindly|genie|hi|hello|hey|ok|okay|sorry|thanks|thank you|now|right now|immediately|right away|can you|could you|will you|would you|i want to|i want you to|i would like to|i'd like to|i need to",
  'my|the|this|that|it|order|orders|one|from|for|mera|mere|meri|mujhe|ye|yeh|ise|isko|ko|ka|ki|ke|se|wala|wale|wali|bhai|abhi|ji|kar do|kardo|karo|kar de|kar dena|kar dijiye|kar dijie|kar dein|karna hai|karna|kijiye',
  'naa|naaku|naku|nenu|ippudu|andi|dayachesi|ee|aa|cheyyi|cheyi|cheyyandi|cheyandi|chesey|cheseyi|cheseyandi|cheyyali|cheyali',
  'मेरा|मेरे|मेरी|मुझे|यह|ये|इस|इसे|इसको|को|का|की|के|से|वाला|वाले|ऑर्डर|आर्डर|कृपया|प्लीज|प्लीज़|अभी|जी|कर दो|कर दें|कर दीजिए|कर दीजिये|कर देना|करो|करें|करना है|करना|कीजिए',
  'నా|నాకు|నేను|ఈ|ఆ|ఆర్డర్|ఆర్డర్ను|ఆర్డరు|దయచేసి|ప్లీజ్|ఇప్పుడు|అండి|చేయి|చెయ్యి|చేయండి|చెయ్యండి|చేసేయి|చేసేయ్|చేసేయండి|చేయాలి',
].join('|'));
const KNOWN = new Set([...GO, ...BESIDE_GO]);
const ASKS_HIM = /(?<!\p{L})(?:can|could|will|would) you(?!\p{L})/u;

/**
 * The order that this message wants cancelled, or `null`, and then he is asked with buttons (D289). The model never decides that. Every
 * word must be known: words of cancelling and of politeness, and beside them only the kitchen or a dish of exactly one order. "Not the
 * dosa", "the last one" or "we already cooked" are all one more word, so none of them needs a rule.
 * It may be an order that can no longer be cancelled: then the server says so, and no other one goes in its place.
 * `asked`: the last answer asked it, so a label, its total or a "yes" to the only one is enough without the word "cancel".
 */
export function whichOrder(message: string, orders: Order[], asked: OpenOrder[] | undefined, saysYes: boolean): string | null {
  const open = orders.filter(({ can_cancel }) => can_cancel);
  const onTheirWay = underWay(orders);
  const tapped = asked?.filter(({ label }) => plain(label) === plain(message)) ?? [];
  if (tapped.length === 1) return tapped[0]!.order_id;
  if (saysYes) return asked ? (asked.length === 1 ? asked[0]!.order_id : null) : open.length === 1 ? open[0]!.order_id : null;
  const text = plain(message);
  const words = text.replace(/[.,;!?।₹\s]+/gu, ' ').trim();
  const wishes = GO.some((go) => ` ${words} `.includes(` ${go} `));
  if ((!wishes && !asked) || (text.includes('?') && !ASKS_HIM.test(text))) return null;
  if (onlyKnown(words, KNOWN)) return wishes && onTheirWay.length === 1 ? open[0]?.order_id ?? null : null;
  const said = words.split(' ');
  const meant = onTheirWay.filter(({ restaurant, items, total }) => [restaurant.name, ...items.map(({ name }) => name)].some((name) => {
    const label = asked && name === restaurant.name ? [String(total)] : [];
    const own = plain(name).split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean);
    return [...wordsOf(name), ...label].some((word) => said.includes(word)) && onlyKnown(words, new Set([...KNOWN, ...own, ...label]));
  }));
  return meant.length === 1 ? meant[0]!.order_id : null;
}
