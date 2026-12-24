import type { Receipt } from '@/contract';
import { isClearYes, saysNothingNew } from './clear-yes';
import { plain } from './plain';
import { minutesIn, N, numbersIn, sumsIn } from './quantity';

const START = '(?<![\\p{L}\\p{M}\\p{N}])';
const END = '(?![\\p{L}\\p{M}\\p{N}])';
const word = (alternatives: string) => new RegExp(`${START}(?:${alternatives})${END}`, 'u');

const ASKS = new RegExp([
  '\\?', '^(?:and |so |ok |but )?(?:is|are|does|do|did|was|has|will|how|what|why|when|where|who|which|explain) ',
  word('kya|kitn[aei]|kab|kais[aei]|kaun\\p{L}*|क्या|कितन[ाेी]|कब|कैस[ाेी]|कौन\\p{L}*').source,
  word('entha|yentha|eppudu|enduku|ela|em[iu]ti|ఎంత|ఎప్పుడు|ఎందుకు|ఎలా|ఏమిటి|ఏంటి').source,
].join('|'), 'u');
/** The dish on the bill, or the bill. "Do you have dosa?" is about another dish. */
const ABOUT = word([
  'it|its|this|these|they|them|the dish|bill|receipt|total|price|cost|delivery|arrive|ye|yeh|is(?:me|mein|ka|ki|ko|e)', 'यह|ये|इस|इस(?:में|का|की|को)|इसे',
  'idi|dee?ni|indulo|ఇది|దీని|దీన్ని|ఇందులో',
].join('|'));
/** Words with which a question asks for something else: "can you make it milder?" */
const WANTS = word([
  'can|could|would|should|possible|make|change|swap|switch|replace|add|remove|cancel|get|give|bring|order|want|need|prefer|instead|another|others?|else|different',
  'something|anything|more|less|fewer|without|about|cheaper|milder|spicier|hotter|lighter|smaller|bigger|better|faster|options?|alternatives?|or|not \\d+',
  'sak\\p{L}*|badal\\p{L}*|kar\\p{L}*|do|dusr\\p{L}*|doosr\\p{L}*|aur|kam|jagah|hata\\p{L}*|bina|alag|chahiye|सक\\p{L}*[\\p{L}\\p{M}]*|बदल[\\p{L}\\p{M}]*|कर[\\p{L}\\p{M}]*|दो|दूसर[\\p{L}\\p{M}]*|और|कम|जगह|हटा[\\p{L}\\p{M}]*|बिना|अलग|चाहिए',
  'maar?ch\\p{L}*|che[sy]\\p{L}*|vere|inko\\p{L}*|badulu|takkuva|tee?s\\p{L}*|vaddu|మార్చ[\\p{L}\\p{M}]*|చే[\\p{L}\\p{M}]*|చెయ్[\\p{L}\\p{M}]*|వేరే|ఇంకో[\\p{L}\\p{M}]*|బదులు|తక్కువ|తీస[\\p{L}\\p{M}]*|వద్దు|లేకుండా',
].join('|'));

/** "Do you know why", "do I pay": the English helper word, not the Hinglish two. */
const HELPER = /^(?:and |so |ok |but )?do (?:you know|i|we|they|these|those)(?!\p{L})/u;
/** A number in a question for the reason only repeats the bill: "why are there 3 dishes?". */
const REASON = word('why|kyu\\p{L}*|kyon|enduku|क्यों|ఎందుకు');
/** The numbers that a question can repeat from the bill. Any other one is a wish: "how much is it for 2?" beside a bill for one. */
export const numbersOf = (receipt: Pick<Receipt, 'items' | 'total' | 'delivery'> | undefined | null): number[] => (
  receipt ? [receipt.total, receipt.delivery.eta_minutes, receipt.items.reduce((sum, { quantity }) => sum + quantity, 0), ...receipt.items.flatMap(({ quantity, unit_price }) => [quantity, unit_price])] : []
);

/** A plain question about the dish or the bill, without a word that may wish for something. Its answer changes no cart. */
export function onlyAsksAboutBill(message: string, known: number[]): boolean {
  const text = plain(message);
  return ASKS.test(text) && ABOUT.test(text) && !WANTS.test(text.replace(HELPER, '')) && (REASON.test(text) || numbersIn(text).every((number) => known.includes(number)));
}

/** "How much is it for all of us?": a question about another size than the one on the bill, also when it names no number. */
const OTHER_SIZE = word([
  `for (?!(?:it|this|that|these|those|them|me|now|today|tonight|(?:the )?(?:bill|order|dish|total|delivery|${N}))(?!\\p{L})|\\d)\\p{L}+|(?:how much|price|cost|total)[^.!?]* with|both|double|twice|triple|if|agar|ke liye|के लिए|अगर`,
  'kosam|andari\\p{L}*|కోసం|అందరి[\\p{L}\\p{M}]*',
].join('|'));

/**
 * False when a message may ask for a change. The bill from before it can then no longer be ordered, also when Genie shows no new one.
 * Only a plain question about the dish or the bill, or words like "thanks", keep it: a question that is missed costs one more
 * message, a change that is missed costs money. So every number in it must stand on the bill or be a limit of the user (`own`).
 */
export function keepsBill(message: string, receipt: Receipt | undefined | null, own: number[] = []): boolean {
  if (isClearYes(message) || saysNothingNew(message)) return true;
  // A limit of 30 minutes or an arrival in 19 is no number of portions: "how much is it for 30?".
  const [sums, minutes] = [sumsIn(message), minutesIn(message)];
  const [portions, prices] = [receipt?.items.map(({ quantity }) => quantity) ?? [], receipt?.items.map(({ unit_price }) => unit_price) ?? []];
  const all = portions.reduce((sum, quantity) => sum + quantity, 0);
  const isKnown = (number: number) => [...portions, ...prices, all, receipt?.total].includes(number) || (own.includes(number) && [...sums, ...minutes].includes(number))
    || (number === receipt?.delivery.eta_minutes && minutes.includes(number));
  return onlyAsksAboutBill(message, [...numbersOf(receipt), ...own]) && !OTHER_SIZE.test(plain(message)) && numbersIn(message).every(isKnown);
}
