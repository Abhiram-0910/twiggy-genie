import type { Receipt } from '@/contract';
import { onlyKnown, plain } from './clear-yes';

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
].map(plain));

type Bill = Pick<Receipt, 'total'> & { items: Pick<Receipt['items'][number], 'name' | 'quantity'>[] };

const bare = (text: string) => plain(text.replace(/[()]/g, ' '));

/** The names of the bill say nothing new. A number must be its total or one of its quantities. */
function isAboutBill(question: string, bill?: Bill): boolean {
  const names = [...new Set((bill?.items ?? []).flatMap(({ name }) => [name, name.replace(/ \(Friend \d+\)$/, ''), name.replace(/\s*\(.*\)$/, '')]).map(bare))].sort((a, b) => b.length - a.length);
  const text = names.reduce((rest, name) => rest.replaceAll(name, ' '), bare(question.replace(/(\d),(?=\d)/g, '$1').replaceAll('₹', ' ')));
  const numbers = [bill?.total, ...(bill?.items ?? []).map(({ quantity }) => quantity)];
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
