import { MAX_QUANTITY } from '@/contract';

const NUMBERS = [
  'one|ek|okati|oka|एक|ఒకటి|ఒక', 'two|do|rendu|दो|రెండు', 'three|teen|moodu|mudu|तीन|మూడు', 'four|ch(?:a|aa)r|nalugu|चार|నాలుగు',
  'five|pa(?:a)?n?ch|aidu|ayidu|पा[ँं]च|ఐదు', 'six|chh?ah?|chhe|aaru|छह|छः|छे|ఆరు', 'seven|saat|edu|सात|ఏడు', 'eight|aath|enimidi|आठ|ఎనిమిది',
  'nine|nau|tommidi|नौ|తొమ్మిది', 'ten|das|padi|दस|పది',
];
const N = `(\\d+|${NUMBERS.join('|')})`;
const START = '(?<![\\p{L}\\p{M}\\p{N}])';
/** "15 minutes", "2 more", "10 cheaper" and "8 pm" are no quantity of the dish. */
const END = '(?![.,]?\\d|[\\p{L}\\p{M}]| ?(?:min|hour|hr|rupee|rs|₹|%|star|percent|bucks|cheaper|off\\b|[ap]\\.?m\\b|more|extra|less|fewer|aur|और|inka|ఇంకా))';
const NOT_ADDED = '(?<!(?:aur|और|inka|inko|ఇంకా|ఇంకో) )';
const NAMED = [
  `${START}(?:make|change|set|turn) (?:it|that|this|them|(?:the )?(?:quantity|number|amount))(?: to| into)? ${N}${END}`,
  `${NOT_ADDED}${START}${N} (?:kar ?do|kar dijiye|kar dena|karo|कर दो|कर दीजिए|कर देना|करो|che(?:yy?|s)[a-z]*|చే[\\p{L}\\p{M}]*|చెయ్[\\p{L}\\p{M}]*)(?![\\p{L}\\p{M}])`,
  `${START}total (?:of )?${N}${END}`,
  `^${N}(?: of (?:it|them|those|these))?(?: please| pls)?[.! ]*$`,
].map((pattern) => new RegExp(pattern, 'gu'));

/** A quantity under a condition is for Genie to work out. In "make it 3, or swap it" the 3 has none. */
const CONDITION = /(?<!\p{L})(?:if|unless|otherwise|or(?! (?:swap|change|replace))|agar|warna|अगर|वरना|అయితే|at most|up to|maximum|max)(?!\p{L})/u;
/** "Take one off", "ek hata do". "Remove the onions" takes no dish away. */
const TAKE_OFF = new RegExp(`${START}(?:(?:take|remove|drop) (?:off |out |away )?(?:${N}|an?(?! (?:bit|little|lot)))|${N} (?:hata|nikal|हटा|निकाल|tee?se|తీసే))(?![\\p{N}])`, 'u');
/** "Less spicy" is about the taste. */
const FEWER = /(?<!\p{L})(?:less(?! (?:spic|oil|salt|sweet|sugar|hot))|fewer|reduce|lower|cheaper|cut|fit|fits|within|as many|kam|sasta|कम|सस्ता|takkuva|తక్కువ)(?!\p{L})/u;

const plain = (message: string) => message.normalize('NFC').toLowerCase().replace(/[०-९]/g, (digit) => String(digit.charCodeAt(0) - 0x0966))
  .replace(/[౦-౯]/g, (digit) => String(digit.charCodeAt(0) - 0x0c66)).replace(/\s+/g, ' ').trim();

/** The quantity one dish shall have after this message: "make it three", "teen kar do". Undefined when none is named clearly. */
export function readQuantity(message: string): number | undefined {
  const text = plain(message);
  if (CONDITION.test(text)) return undefined;
  const words = new Set(NAMED.flatMap((pattern) => [...text.matchAll(pattern)].map((found) => found[1]!)));
  const [word] = words;
  if (!word || words.size > 1) return undefined; // two numbers are for two dishes
  const quantity = /^\d/.test(word) ? Number(word) : NUMBERS.findIndex((names) => new RegExp(`^(?:${names})$`, 'u').test(word)) + 1;
  return quantity >= 1 && quantity <= MAX_QUANTITY ? quantity : undefined;
}

/** True when the user leaves it to Genie to take fewer, for example to stay in the budget. */
export const mayLower = (message: string): boolean => [CONDITION, FEWER, TAKE_OFF].some((words) => words.test(plain(message)));

/** "Do you know" is no two, and "this one" is no one. */
const NO_NUMBER = /(?<!\p{L})(?:do (?:you|i|we|they|not|the|these|those)|(?:which|this|that|the|first|second|third|last|other|another|each|every|any|no) one)(?!\p{L})/gu;
/** Every number in the message, in digits or as a word up to ten. */
export const numbersIn = (message: string): number[] => (
  [...plain(message).replace(/(\d),(?=\d)/g, '$1').replace(NO_NUMBER, ' ').matchAll(new RegExp(`${START}${N}(?![\\p{L}\\p{M}\\p{N}])`, 'gu'))]
    .map(([, word]) => (/^\d/.test(word!) ? Number(word) : NUMBERS.findIndex((names) => new RegExp(`^(?:${names})$`, 'u').test(word!)) + 1))
);
/** The message says this number at all: "just one for me". Then taking dishes away down to it is the user's own wish. */
export const namesNumber = (message: string, quantity: number): boolean => numbersIn(message).includes(quantity);
