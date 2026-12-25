import type { AnswerLanguage } from '@/contract/policy';
import { hi } from './hi';
import { te } from './te';

export type Sentence = keyof typeof hi;
export type PageLanguage = 'en' | 'hi' | 'te';
type Values = Record<string, string | number>;
export type Words = {
  /** `{name}` in a sentence is filled from `values`. */
  (text: Sentence, values?: Values): string;
  /** A sentence that came from the server or a hook: translated when the book has it, otherwise as it is. */
  any: (text: string) => string;
  /** One or more: the English "dish" and "dishes" are two sentences, and so they are here. */
  count: (count: number, one: Sentence, more: Sentence, values?: Values) => string;
  language: PageLanguage;
};

const BOOKS: Record<PageLanguage, Partial<Record<string, string>>> = { en: {}, hi, te };
const fill = (text: string, values: Values) => text.replace(/\{(\w+)\}/g, (gap, name: string) => String(values[name] ?? gap));

function wordsIn(language: PageLanguage): Words {
  const any = (text: string) => BOOKS[language][text] ?? text;
  const say = (text: Sentence, values: Values = {}) => fill(any(text), values);
  return Object.assign(say, {
    any, language,
    count: (count: number, one: Sentence, more: Sentence, values: Values = {}) => say(count === 1 ? one : more, { count: count.toLocaleString('en-IN'), ...values }),
  });
}
export const WORDS: Record<PageLanguage, Words> = { en: wordsIn('en'), hi: wordsIn('hi'), te: wordsIn('te') };
/** Hinglish is spoken and typed. The page itself stays English there, and also as long as nobody has chosen. */
export const pageLanguage = (chosen: AnswerLanguage): PageLanguage => (chosen === 'hi' || chosen === 'te' ? chosen : 'en');

/** The language that a text is written in, as far as its letters tell. For the `lang` attribute, so that a screen reader says it right. */
export const langOf = (text: string): PageLanguage | undefined => (/\p{Script=Telugu}/u.test(text) ? 'te' : /\p{Script=Devanagari}/u.test(text) ? 'hi' : /[a-z]/i.test(text) ? 'en' : undefined);
