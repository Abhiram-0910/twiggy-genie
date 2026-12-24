import { CUISINES } from '@/contract';

export type Cuisine = (typeof CUISINES)[number];

/** Words for each cuisine in the languages of Genie. "chini" is sugar and "sweet corn" is no dessert, so both are left out. */
const WORDS: Record<Cuisine, string> = {
  Biryani: 'bir[iy]{1,2}anis?|briyanis?|बिरयानी|बिरियानी|బిర్యానీ|బిరియానీ|బిర్యాని',
  Chinese: 'chinese|चाइनीज़?|चायनीज़?|चीनी (?:खाना|खाने|डिश)|చైనీస్',
  Desserts: 'desserts?|sweets|something sweet|sweet dish(?:es)?|meetha|metha|mitha|mithai|teepi|theepi|मीठा|मीठे|मिठाई|डेज़?र्ट|తీపి|స్వీట్(?:స్|లు)?|డెజర్ట్(?:స్|లు)?|మిఠాయి',
  Healthy: 'healthy|health food|sehatmand|arogyakaram\\p{L}*|हेल्दी|सेहतमंद|పోషకాహారం|హెల్తీ|ఆరోగ్యకరమైన',
  'North Indian': '(?:north|uttar) (?:indian?|bhartiya|bharatiya)|uttara bharat\\p{L}*|punjabi|mughlai|उत्तर भारतीय|नॉर्थ इंडियन|पंजाबी|मुग़?लई|ఉత్తర భారత\\p{L}*|నార్త్ ఇండియన్|పంజాబీ',
  Seafood: 'sea ?foods?|samudri|सी ?फ़?ूड|समुद्री|సీ ?ఫుడ్|సముద్రపు',
  'South Indian': '(?:south|dakshin) (?:indian?|bhartiya|bharatiya)|dakshina bharat\\p{L}*|andhra|udupi|chettinad|दक्षिण भारतीय|साउथ इंडियन|ఆంధ్ర|దక్షిణ భారత\\p{L}*|సౌత్ ఇండియన్',
  'Street Food': 'street ?foods?|chaats?|स्ट्रीट फ़?ूड|चाट|స్ట్రీట్ ఫుడ్|చాట్',
};
const FINDERS = CUISINES.map((cuisine) => [cuisine, new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])(?:${WORDS[cuisine].normalize('NFC')})(?![\\p{L}\\p{M}\\p{N}])`, 'iu')] as const);

const plain = (text: string) => text.normalize('NFC').replace(/[\s-]+/g, ' ');

/** The text without the names of cuisines. */
export const withoutCuisines = (text: string) => FINDERS.reduce((rest, [, finder]) => rest.replace(finder, ' '), plain(text));

const NOT = /(?<!\p{L})(?:no|not|don['’]?t|never|without|except|instead of|rather than|other than|or|nahi+n?|mat|bina|vaddu|नहीं|मत|बिना|వద్దు|లేకుండా)(?!\p{L})/iu;
/** The one cuisine that a message wishes for: "only Chinese food". Undefined with two of them, with an "or", or with a no in the message. */
export function wishedCuisine(message: string): Cuisine | undefined {
  const [cuisine, second] = readCuisines(message);
  return second || NOT.test(message) ? undefined : cuisine;
}

/** The cuisines that a text names, in English, Hinglish, Hindi or Telugu. */
export function readCuisines(text: string): Cuisine[] {
  return FINDERS.filter(([, finder]) => finder.test(plain(text))).map(([cuisine]) => cuisine);
}
