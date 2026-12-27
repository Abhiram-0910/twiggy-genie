import { plain } from './plain';

const each = (first: string[], then: string[]) => first.flatMap((one) => then.map((two) => `${one} ${two}`));
/** Words that ask for the order itself. A microphone seldom hears them by mistake, so a spoken one needs less than a bare yes (D326). */
const ORDER = [
  ...each(['place', 'confirm', 'book'], ['the order', 'order', 'my order', 'this order', 'that order']), 'place it', 'order it', 'order now', 'order this', 'order that',
  ...each(['order', 'yeh order', 'ye order', 'ee order', 'order place', 'order confirm', 'order book', 'place order'], ['kar do', 'kardo', 'kar dijiye', 'kar dena', 'karo', 'kariye', 'cheyyi', 'cheyi', 'cheyyandi', 'cheyandi', 'chesey', 'cheseyi', 'cheseyandi', 'pettu', 'pettandi']),
  'mangwa do', 'मंगवा दो',
  ...each(['ऑर्डर', 'यह ऑर्डर', 'ये ऑर्डर', 'आर्डर', 'ऑर्डर प्लेस', 'ऑर्डर कन्फर्म', 'ऑर्डर बुक', 'प्लेस ऑर्डर'], ['कर दो', 'कर दीजिए', 'कर दीजिये', 'कर देना', 'करो', 'कीजिए', 'करिए']),
  ...each(['ఆర్డర్', 'ఈ ఆర్డర్', 'ఆర్డర్ ప్లేస్', 'ఆర్డర్ కన్ఫర్మ్', 'ఆర్డర్ బుక్'], ['చేయి', 'చెయ్యి', 'చేయండి', 'చెయ్యండి', 'చేసేయ్', 'చేసేయండి', 'పెట్టు', 'పెట్టండి']),
  // English words in the letters of the language that the recogniser is set to.
  ...each(['प्लेस', 'कन्फर्म'], ['द ऑर्डर', 'दि ऑर्डर', 'ऑर्डर', 'माय ऑर्डर']), ...each(['ప్లేస్', 'కన్ఫర్మ్'], ['ద ఆర్డర్', 'ది ఆర్డర్', 'ఆర్డర్', 'మై ఆర్డర్']),
];
/** Words that say yes to a receipt. English, Hinglish, Hindi, Telugu. Longer ones first, so "ok" does not cut "okay". */
const YES = [
  ...ORDER, 'yes', 'yess', 'yeah', 'yep', 'yup', 'ya', 'ok', 'okay', 'okey', 'sure', 'confirm', 'confirmed', 'i confirm', 'go ahead', 'do it', 'book it', 'go for it', 'sounds good',
  'haan', 'han', 'haa', 'ha', 'haan ji', 'ji haan', 'ji', 'theek hai', 'thik hai', 'theek he', 'thik he', 'kar do', 'kardo', 'kar dijiye', 'kar dena',
  'mangao', 'bilkul', 'pakka',
  'हाँ', 'हां', 'हा', 'जी', 'जी हाँ', 'जी हां', 'ठीक है', 'कर दो', 'कर दीजिए', 'बिल्कुल', 'पक्का',
  'avunu', 'avnu', 'sare', 'sari', 'saree', 'cheyyi', 'cheyi', 'cheyyandi', 'cheyandi', 'chesey', 'cheseyi', 'cheseyandi',
  'అవును', 'సరే', 'చేయి', 'చెయ్యి', 'చేయండి', 'చెయ్యండి', 'చేసేయ్', 'చేసేయండి',
];
/** Words that may stand next to a yes without changing it. No number and no "but" is in here, on purpose. */
const POLITE = [
  'please', 'pls', 'plz', 'now', 'it', 'this', 'that', 'the', 'order', 'my', 'thanks', 'thank you', 'genie', 'looks good', 'looks great',
  'good', 'great', 'perfect', 'fine', 'all good', 'bhai', 'abhi', 'ise', 'isko', 'yeh', 'ye', 'andi', 'idi',
  'ऑर्डर', 'अभी', 'इसे', 'यह', 'प्लीज', 'ఆర్డర్', 'ఇది', 'ప్లీజ్', 'అండి',
];

const longestFirst = (words: string[]) => [...words].sort((a, b) => b.length - a.length).join('|');
const KNOWN = new Set([...YES, ...POLITE]);
const hasOne = (words: string[]) => new RegExp(`(?:^| )(?:${longestFirst(words)})(?= |$)`, 'u');
const [HAS_YES, HAS_ORDER] = [hasOne(YES), hasOne(ORDER)];

/** Known phrases from the first word to the last. Not one pattern: "haan ji" is one phrase or two, and a pattern would try every mix of them. */
export function onlyKnown(text: string, known: Set<string> = KNOWN): boolean {
  const words = text.split(' ');
  const longest = Math.max(...[...known].map((phrase) => phrase.split(' ').length));
  const reached = new Set([0]);
  for (let from = 0; from < words.length; from += 1) {
    if (!reached.has(from)) continue;
    for (let to = from + 1; to <= Math.min(from + longest, words.length); to += 1) {
      if (known.has(words.slice(from, to).join(' '))) reached.add(to);
    }
  }
  return reached.has(words.length);
}

/** Only the words: "Yes — go ahead!" is "yes go ahead". */
export const wordsOf = (message: string) => plain(message.replace(/👍|✅/gu, ' yes ').replace(/\p{Emoji_Modifier}/gu, '')).replace(/[.,!।\s]+/gu, ' ').trim();

/** "Thanks", "looks good": it wishes nothing, and it is no yes either. */
export const saysNothingNew = (message: string): boolean => onlyKnown(wordsOf(message));

/**
 * True only when the whole message is a yes. Every word must be known here, so "yes, but make it two", "yes?" and
 * "haan do" (do = two) are not: a yes that is missed costs one more message, a yes that is made up costs money.
 */
export function isClearYes(message: string): boolean {
  if (message.includes('?')) return false;
  const text = wordsOf(message);
  return HAS_YES.test(text) && onlyKnown(text);
}
/** "Place the order", "haan, order kar do": a clear yes that names what it wants. "Place the order for two" holds an unknown word, so it is none. */
export const isOrderPhrase = (message: string): boolean => isClearYes(message) && HAS_ORDER.test(wordsOf(message));
const NO = ['no', 'nope', 'nah', 'nahi', 'nahin', 'nahi nahi', 'ji nahi', 'mat karo', 'rehne do', 'नहीं', 'नही', 'जी नहीं', 'मत करो', 'रहने दो', 'vaddu', 'voddu', 'vaddandi', 'ledu', 'kaadu', 'వద్దు', 'వద్దండి', 'లేదు', 'కాదు', "don't", 'do not', 'leave it', 'keep it', 'cancel'];
const NOES = new Set([...NO, 'please', 'thanks', 'thank you', 'genie', 'ji', 'andi', 'sorry', 'as it is', "don't save it", "don't do it"].map(wordsOf));
/** Every word of it says no. "No, make it 600" is something else. */
export const isClearNo = (message: string): boolean => { const text = wordsOf(message); return NO.some((no) => ` ${text} `.includes(` ${wordsOf(no)} `)) && onlyKnown(text, NOES); };
/** "Ji" and "ya" are too small to be a yes inside a sentence. */
const SOME_YES = new RegExp(`(?:^| )(?:${longestFirst(YES.filter((word) => !['ji', 'जी', 'ya', 'ha', 'हा', 'han'].includes(word)))})(?= |$)`, 'u');
const HARMLESS = /(?<!\p{L})(?:no (?:problem|worries|issues?)|not (?:a problem|too|very|so) ?\p{L}*|koi baat nahi+n?|कोई बात नहीं)(?!\p{L})/gu;
const DECLINES = /(?<![\p{L}\p{M}])(?:no|nope|nah|not|never|\p{L}+n't|dont|nahi+n?|mat|instead|(?:something|anything) else|kuchh? aur|नहीं|मत|कुछ और|vaddu|voddu|వద్దు|వేరే)(?![\p{L}\p{M}])/u;
/** A yes with other words around it, as in "ok add that one". "No thanks, it's ok" is none. */
export function holdsYes(message: string): boolean {
  const text = wordsOf(message);
  return SOME_YES.test(text) && !DECLINES.test(text.replace(HARMLESS, ' '));
}
