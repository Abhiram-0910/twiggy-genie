/** Words that say yes to a receipt. English, Hinglish, Hindi, Telugu. Longer ones first, so "ok" does not cut "okay". */
const YES = [
  'yes', 'yess', 'yeah', 'yep', 'yup', 'ya', 'ok', 'okay', 'okey', 'sure', 'confirm', 'confirmed', 'i confirm', 'go ahead', 'do it', 'place it',
  'place the order', 'place order', 'place my order', 'order it', 'order now', 'book it', 'go for it', 'sounds good',
  'haan', 'han', 'haa', 'ha', 'haan ji', 'ji haan', 'ji', 'theek hai', 'thik hai', 'theek he', 'thik he', 'kar do', 'kardo', 'kar dijiye', 'kar dena',
  'order kar do', 'order kardo', 'mangwa do', 'mangao', 'bilkul', 'pakka',
  'हाँ', 'हां', 'हा', 'जी', 'जी हाँ', 'जी हां', 'ठीक है', 'कर दो', 'कर दीजिए', 'ऑर्डर कर दो', 'मंगवा दो', 'बिल्कुल', 'पक्का',
  'avunu', 'avnu', 'sare', 'sari', 'saree', 'cheyyi', 'cheyi', 'cheyyandi', 'cheyandi', 'chesey', 'cheseyi', 'cheseyandi', 'order cheyyi', 'order cheyandi',
  'అవును', 'సరే', 'చేయి', 'చెయ్యి', 'చేయండి', 'చెయ్యండి', 'చేసేయ్', 'చేసేయండి', 'ఆర్డర్ చేయి', 'ఆర్డర్ చేయండి', 'ఆర్డర్ చెయ్యండి',
];
/** Words that may stand next to a yes without changing it. No number and no "but" is in here, on purpose. */
const POLITE = [
  'please', 'pls', 'plz', 'now', 'it', 'this', 'that', 'the', 'order', 'my', 'thanks', 'thank you', 'genie', 'looks good', 'looks great',
  'good', 'great', 'perfect', 'fine', 'all good', 'bhai', 'abhi', 'ise', 'isko', 'yeh', 'ye', 'andi', 'idi',
  'ऑर्डर', 'अभी', 'इसे', 'यह', 'प्लीज', 'ఆర్డర్', 'ఇది', 'ప్లీజ్', 'అండి',
];

const longestFirst = (words: string[]) => [...words].sort((a, b) => b.length - a.length).join('|');
const KNOWN = new Set([...YES, ...POLITE]);
const LONGEST = Math.max(...[...KNOWN].map((phrase) => phrase.split(' ').length));
const HAS_YES = new RegExp(`(?:^| )(?:${longestFirst(YES)})(?= |$)`, 'u');

/** Known phrases from the first word to the last. Not one pattern: "haan ji" is one phrase or two, and a pattern would try every mix of them. */
function onlyKnown(text: string): boolean {
  const words = text.split(' ');
  const reached = new Set([0]);
  for (let from = 0; from < words.length; from += 1) {
    if (!reached.has(from)) continue;
    for (let to = from + 1; to <= Math.min(from + LONGEST, words.length); to += 1) {
      if (KNOWN.has(words.slice(from, to).join(' '))) reached.add(to);
    }
  }
  return reached.has(words.length);
}

const plain = (message: string) => message.normalize('NFC').toLowerCase().replace(/👍|✅/gu, ' yes ')
  .replace(/[.,!।\s\u200b-\u200d\ufe0f]+/gu, ' ').replace(/\p{Emoji_Modifier}/gu, '').trim();

/** "Shall I place it?", "Order kar doon?", also in Hindi and Telugu. */
const TO_PLACE = /\b(?:place|order|confirm|book|proceed|go ahead)\b|^\W*(?:so )?(?:(?:shall|should|may|can) i|(?:is (?:that|this|it) |all |looks |sound(?:s)? )?(?:ok|okay|good|fine|right|correct)|theek hai)\W*$|ऑर्डर|आर्डर|ఆర్డర్/iu;
const MORE = /\b(?:add|also|too|as well|else|other|another|more|extra|with (?:it|that)|bhi|aur|kuch|inka|inko)\b|भी|और|कुछ|కూడా|ఇంకా|ఇంకో|మరో/iu;
/** The text beside a bill asks something other than if the bill shall be ordered. An unknown question counts: that costs one more message. */
export const asksForMore = (text: string): boolean => (text.match(/[^.!?।\n]+(?=[?？])/gu) ?? []).some((question) => !TO_PLACE.test(question) || MORE.test(question));

/** "Thanks", "looks good": it wishes nothing, and it is no yes either. */
export const saysNothingNew = (message: string): boolean => onlyKnown(plain(message));

/**
 * True only when the whole message is a yes. Every word must be known here, so "yes, but make it two", "yes?" and
 * "haan do" (do = two) are not: a yes that is missed costs one more message, a yes that is made up costs money.
 */
export function isClearYes(message: string): boolean {
  if (message.includes('?')) return false;
  const text = plain(message);
  return HAS_YES.test(text) && onlyKnown(text);
}
