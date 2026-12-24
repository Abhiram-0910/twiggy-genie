import type { Receipt } from '@/contract';
import { catalog } from '@/server/catalog';
import { onlyKnown, wordsOf } from './clear-yes';
import { numbersOf } from './keeps-bill';
import { plain } from './plain';
import { cartCountsIn, portionsIn, sumsIn, withoutUnitPrices } from './quantity';

/**
 * Every word that a question about the bill itself may consist of. It is a closed list on purpose: with one other word in it,
 * as in "Should I order a lassi?", the question is about something else, and a yes to it must not place this bill (D188, D191).
 */
const WORDS = new Set([
  'shall i', 'shall we', 'should i', 'should we', 'may i', 'can i', 'could i', 'do you want', 'do you want me', 'would you like', 'would you like me', 'want me', 'ready',
  'to', 'place', 'order', 'confirm', 'book', 'proceed', 'go ahead', 'go ahead with', 'proceed with', 'it', 'this', 'that', 'the', 'your', 'for you', 'for', 'at', 'of', 'a total of', 'total',
  'in total', 'now', 'then', 'so', 'and', 'please', 'is', 'looks', 'sound', 'sounds', 'ok', 'okay', 'good', 'fine', 'right', 'correct', 'all good', 'rupees', 'rs',
  'kya', 'main', 'mai', 'hum', 'aap', 'ise', 'isko', 'yeh', 'ye', 'yahi', 'aapka', 'aapke liye', 'ke liye', 'abhi', 'to', 'toh', 'phir', 'ji', 'mein', 'me', 'ka', 'kar', 'karu', 'karun', 'karoon', 'karein',
  'karna', 'karna hai', 'karna chahte hain', 'karna chahenge', 'karwana hai', 'doon', 'dun', 'du', 'doo', 'dein', 'theek hai', 'thik hai',
  'क्या', 'मैं', 'हम', 'आप', 'इसे', 'इसको', 'यह', 'ये', 'आपका', 'आपके लिए', 'के लिए', 'अभी', 'तो', 'फिर', 'में', 'का', 'ऑर्डर', 'आर्डर', 'प्लेस', 'कन्फर्म', 'बुक', 'कर', 'करूँ', 'करूं', 'करें', 'करना',
  'करना है', 'करना चाहते हैं', 'करना चाहेंगे', 'दूँ', 'दूं', 'दें', 'ठीक है', 'रुपये',
  'nenu', 'idi', 'deenni', 'dinni', 'ee', 'mee', 'ippudu', 'cheyana', 'cheyyana', 'cheyala', 'cheyyala', 'cheyamantara', 'cheyyamantara', 'cheseyana', 'pettana', 'pettala',
  'నేను', 'ఇది', 'దీన్ని', 'దీనిని', 'ఈ', 'మీ', 'మీకు', 'ఇప్పుడు', 'ఆర్డర్', 'ఆర్డర్‌ను', 'ప్లేస్', 'కన్ఫర్మ్', 'బుక్', 'చేయనా', 'చెయ్యనా', 'చేయాలా', 'చెయ్యాలా', 'చేయమంటారా', 'చెయ్యమంటారా', 'చేసేయనా',
  'పెట్టనా', 'పెట్టాలా', 'సరేనా', 'రూపాయలకు',
  'dish', 'dishes', 'डिश', 'వంటకాలు',
].map(wordsOf));

type Bill = Pick<Receipt, 'total'> & { items: Pick<Receipt['items'][number], 'name' | 'quantity'>[] };

/** The names of the bill say nothing new. A number must be its total or one of its quantities. */
function isAboutBill(question: string, bill?: Bill): boolean {
  const names = [...new Set((bill?.items ?? []).flatMap(({ name }) => [name, name.replace(/ \(Friend \d+\)$/, ''), name.replace(/\s*\(.*\)$/, '')]).map(wordsOf))].sort((a, b) => b.length - a.length);
  const text = names.reduce((rest, name) => rest.replaceAll(name, ' '), wordsOf(question.replaceAll('₹', ' ')));
  const quantities = (bill?.items ?? []).map(({ quantity }) => quantity);
  const numbers = [bill?.total, ...quantities, quantities.reduce((sum, quantity) => sum + quantity, 0)];
  const words = text.split(' ').filter((word) => word && !(/^\d+$/.test(word) && numbers.includes(Number(word))));
  return !words.length || onlyKnown(words.join(' '), WORDS);
}

/** A sentence ends before a space or at the end, so "4.5" is no end. */
const SENTENCES = /[\s\S]*?(?:[.!?？।]+["'”’)]*(?=\s|$)|\n|$)/g;
const sentencesOf = (text: string) => text.match(SENTENCES)?.filter(Boolean) ?? [];
const asks = (sentence: string) => /[?？]/.test(sentence);

/** The text beside a bill asks something other than if the bill shall be ordered. An unknown question counts: that costs one more message. */
export const asksElse = (text: string, bill?: Bill): boolean => sentencesOf(text).some((sentence) => asks(sentence) && !isAboutBill(sentence.replace(/[?？"'”’)]+/g, ' '), bill));

/** Without the model's own "Shall I place it?". Code asks that question itself, with the total in it. */
export const withoutOrderQuestion = (text: string, bill: Bill): string => (
  sentencesOf(text).filter((sentence) => !asks(sentence) || asksElse(sentence, bill)).join('')
);

/** Where the last finished sentence ends. What stands behind it may still become a question. */
export const lastEnd = (text: string): number => {
  const ends = [...text.matchAll(/[.!?？।]+["'”’)]*\s+|\n/g)].at(-1);
  return ends ? ends.index + ends[0].length : 0;
};

/** Names of kitchens end in a number that says nothing about the bill. */
const KITCHENS = new RegExp(`(?<!\\p{L})(?:${catalog.restaurants.map(({ name }) => plain(name)).sort((a, b) => b.length - a.length).join('|')})(?!\\p{N})`, 'gu');
export const withoutKitchens = (text: string) => plain(text).replace(KITCHENS, ' ');

/**
 * The text beside a bill names a number of portions or a sum that does not stand on it: "twelve portions would be ₹3,264". A yes to that
 * is no yes to this bill (D199). `own`: the limits of the user. "One plate" beside a bill for three counts too: it can mean that Genie changed the cart.
 */
export function namesOther(text: string, bill: Pick<Receipt, 'items' | 'total' | 'delivery' | 'restaurant'>, own: number[]): boolean {
  const names = [...new Set(bill.items.flatMap(({ name }) => [name, name.replace(/\s*\(.*\)$/, '')]).map((name) => plain(name)))].sort((a, b) => b.length - a.length);
  const rest = names.reduce((left, name) => left.replaceAll(name, ' # '), withoutKitchens(text)).replace(/\s+/g, ' ').replace(/# s(?!\p{L})/gu, '#');
  const known = [...numbersOf(bill), ...bill.items.map(({ line_total }) => line_total), ...own];
  const quantities = bill.items.map(({ quantity }) => quantity);
  const prices = bill.items.map(({ unit_price }) => unit_price);
  const counts = [...quantities, quantities.reduce((sum, quantity) => sum + quantity, 0)];
  // "₹272 for one plate, ₹816 in all" is right beside a bill for three. Without the total it may be another order. "₹343 × 2" stands on the bill as well.
  const portions = portionsIn(sumsIn(rest).includes(bill.total) ? withoutUnitPrices(rest, prices) : rest).filter((count) => !prices.includes(count));
  // "స్వీట్ కార్నర్ 85": in other letters the name of the kitchen is not known, only its number.
  const kitchen = Number(bill.restaurant.name.match(/\d+$/)?.[0]);
  const marked = sumsIn(rest, false);
  return sumsIn(rest).some((sum) => !known.includes(sum) && (sum !== kitchen || marked.includes(sum))) || [...portions, ...cartCountsIn(rest).filter((count) => count !== bill.total)].some((count) => !counts.includes(count));
}
