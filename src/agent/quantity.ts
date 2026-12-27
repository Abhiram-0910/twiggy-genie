import { MAX_QUANTITY } from '@/contract';
import { plain } from './plain';

const NUMBERS = [
  'one|ek|okati|oka|एक|ఒకటి|ఒక', 'two|do|rendu|दो|రెండు', 'three|teen|moodu|mudu|तीन|మూడు', 'four|ch(?:a|aa)r|nalugu|चार|నాలుగు',
  'five|pa(?:a)?n?ch|aidu|ayidu|पा[ँं]च|ఐదు', 'half (?:a )?dozen|aadha darjan|आधा दर्जन|six|chh?ah?|chhe|aaru|छह|छः|छे|ఆరు', 'seven|saat|edu|सात|ఏడు', 'eight|aath|enimidi|आठ|ఎనిమిది',
  'nine|nau|tommidi|नौ|తొమ్మిది', 'ten|das|padi|दस|పది', 'eleven|gyarah|ग्यारह|పదకొండు', '(?:a )?dozen|twelve|darjan|baa?rah|pannendu|दर्जन|डज़?न|बारह|డజను?|పన్నెండు',
  'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty|bees|iravai|बीस|ఇరవై',
];
const TENS = ['twenty', 'thirty', 'fort?y', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const UNITS = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
const BIG = TENS.map((ten, index) => [new RegExp(`(?<!\\p{L})${ten}(?: (${UNITS.join('|')}))?(?!\\p{L})`, 'gu'), (index + 2) * 10] as const);
/** "Twenty five" is 25 and not a 20 beside a 5. */
const withDigits = (text: string) => BIG.reduce((left, [words, ten]) => left.replace(words, (_, unit?: string) => String(ten + (unit ? UNITS.indexOf(unit) + 1 : 0))), text);
const read = (message: string) => withDigits(plain(message));

/** A number in digits, or as a word up to twenty. */
export const N = `(\\d+|${NUMBERS.join('|')})`;
const valueOf = (word: string) => (/^\d/.test(word) ? Number(word) : NUMBERS.findIndex((names) => new RegExp(`^(?:${names})$`, 'u').test(word)) + 1);
const START = '(?<![\\p{L}\\p{M}\\p{N}])';
/** "One and a half hundred", "two and a half": each is one word in Hindi. */
const HALVES: [string, number][] = [['dedh|डेढ़', 1.5], ['dhai|dhaai|ढाई', 2.5]];
const AND_A_HALF = 'sadhe|saadhe|साढ़े';
/** Behind a hundred only. "Saath" is left out: it is far more often "with". */
const LOCAL_TENS: [string, number][] = [['bees|बीस|iravai|ఇరవై', 20], ['pachees|pachchis|पच्चीस', 25], ['tees|तीस|muppai|ముప్పై', 30], ['cha?alis|चालीस|nalabhai|నలభై', 40], ['pacha+s|पचास|ya+bhai|యాభై', 50], ['साठ|aravai|అరవై', 60],
  ['sattar|सत्तर|debbai|డెబ్బై', 70], ['assi|अस्सी|enabhai|ఎనభై', 80], ['nabbe|नब्बे|tombhai|తొంభై', 90]];
const inList = (list: [string, number][], word: string) => list.find(([names]) => new RegExp(`^(?:${names})$`, 'u').test(word))?.[1];
const namesOf = (list: [string, number][]) => list.map(([names]) => names).join('|');
const [HUNDRED_WORD, THOUSAND_WORD] = ['hundred|sau|सौ|vand(?:a|al[aue])|వంద(?:ల|లు|లే)?', 'thousand|haz(?:aa|a)r|हज़ार|हजार|వే(?:ల|లు)'];
/** One word of a sum: "five", "hundred", "पचास". */
export const NUMBER_WORD = new RegExp(`^(?:${[...NUMBERS, ...TENS, HUNDRED_WORD, THOUSAND_WORD].join('|')}|${namesOf(LOCAL_TENS)}|${namesOf(HALVES)}|${AND_A_HALF})$`.normalize('NFC'), 'u');
const counted = (unit: string) => `(?:(${AND_A_HALF}) )?(\\d+(?:\\.\\d+)?|${NUMBERS.join('|')}|${namesOf(HALVES)}|an?) (${unit})(?![\\p{L}\\p{M}])`;
const THOUSANDS = /^(?:thou|haz|ह|వే)/u;
const PART = new RegExp(counted(`${HUNDRED_WORD}|${THOUSAND_WORD}`).normalize('NFC'), 'gu');
const BELOW_100 = `(?:${TENS.join('|')})(?: (?:${UNITS.join('|')}))?|${namesOf(LOCAL_TENS)}|${NUMBERS.join('|')}`;
const LAST = '(?![\\p{L}\\p{M}\\p{N}])';
/** Only "one thousand five hundred" is one amount of two parts. "Two hundred and three hundred" are two. */
const AMOUNT = new RegExp((`${START}(?:(?:${counted(THOUSAND_WORD)}(?: ${counted(HUNDRED_WORD)})?|${counted(HUNDRED_WORD)})(?: (?:and |aur |और |మరియు )?(${BELOW_100})${LAST}(?! (?:${HUNDRED_WORD}|${THOUSAND_WORD})${LAST}))?`
  + `|(?:${HUNDRED_WORD}|${THOUSAND_WORD})${LAST})`).normalize('NFC'), 'gu');
/** Money, the words of a limit that stand behind their amount in Hindi and Telugu, or the end of the sentence. */
const IS_MONEY = new RegExp((`^ ?(?:₹|rs|inr|rupee|bucks|rupaye|rupay|rupaiye|रुप|रूप|रु|రూ|(?:(?:ke (?:andar|under)|se (?:kam|niche|zyada|jyada)|tak|max(?:imum)?|total|budget|limit|or (?:less|below|under)|lopu|lopala|kante takkuva|से कम|के अंदर|तक|లోపు|లోపల|కంటే తక్కువ)${LAST})`
  + `|(?:(?:in )?total |only |please |pls |plz )*(?:in total|only|please|pls|plz)? ?(?:$|[.,;!?।]))`).normalize('NFC'), 'u');
/**
 * Amounts in words. Code reads one only when it knows the whole phrase and money or the end of the sentence follows (D290): "five hundred"
 * is 500, "dhai sau rupaye" 250, "one thousand five hundred" 1500. Any other one, as in "two hundred twenty rotis", stays in words and
 * goes into `unsure`, which leads to the question. `text` has gone through `plain`.
 */
export function readAmounts(text: string): { text: string; unsure: number[] } {
  const unsure: number[] = [];
  const read = text.normalize('NFC').replace(AMOUNT, (all: string, ...found: unknown[]) => {
    const [at, whole] = found.slice(-2) as [number, string];
    const rest = found.at(-3) as string | undefined;
    const parts = [...all.matchAll(PART)];
    const sum = parts.reduce((so_far, [, half, count = '', unit = '']) => (
      so_far + ((inList(HALVES, count) ?? (/^an?$/.test(count) ? 1 : valueOf(count))) + (half ? 0.5 : 0)) * (THOUSANDS.test(unit) ? 1000 : 100)), 0) || (THOUSANDS.test(all) ? 1000 : 100);
    const value = sum + (rest ? inList(LOCAL_TENS, rest) ?? valueOf(withDigits(rest)) : 0);
    if (parts.length && IS_MONEY.test(whole.slice(at + all.length))) return String(value);
    unsure.push(value);
    return all;
  });
  return { text: withDigits(read), unsure };
}
export const hundredsInDigits = (text: string) => readAmounts(text).text;
/** "15 minutes", "2 more", "2 dozen", "10 cheaper" and "8 pm" are no quantity of the dish. */
const END = '(?![.,]?\\d|[\\p{L}\\p{M}]| ?(?:dozen|darjan|min|hour|hr|rupee|rs|₹|%|star|percent|bucks|cheaper|off\\b|[ap]\\.?m\\b|more|extra|less|fewer|aur|और|inka|ఇంకా))';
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

/** The quantity one dish shall have after this message: "make it three", "teen kar do". Undefined when none is named clearly. */
export function readQuantity(message: string): number | undefined {
  const text = read(message);
  if (CONDITION.test(text)) return undefined;
  const words = new Set(NAMED.flatMap((pattern) => [...text.matchAll(pattern)].map((found) => found[1]!)));
  const [word] = words;
  if (!word || words.size > 1) return undefined; // two numbers are for two dishes
  const quantity = valueOf(word);
  return quantity >= 1 && quantity <= MAX_QUANTITY ? quantity : undefined;
}

/** True when the user leaves it to Genie to take fewer, for example to stay in the budget. */
export const mayLower = (message: string): boolean => [CONDITION, FEWER, TAKE_OFF].some((words) => words.test(plain(message)));

/** "Do you know" is no two, "this one" and "a milder one" are no one, and the "do" of "badal do" is a helper. */
const NO_NUMBER = new RegExp([
  'do (?:you|i|we|they|not|the|these|those)', '(?:which|this|that|the|first|second|third|last|other|another|each|every|any|no) one', '(?:an?|the|some|any) (?:(?!(?:for|to|with|of|from|just|only|is|it|and|or) )\\p{L}+ ){1,3}one',
  '(?:kar|badal|de|bana|hata|nikal|mangwa|rakh|daal|dal|bhej|laga|bata) ?do', '(?:कर|बदल|दे|बना|हटा|निकाल|मंगवा|रख|डाल|भेज|लगा|बता) ?दो',
].map((words) => `${START}(?:${words})(?![\\p{L}\\p{M}])`).join('|'), 'gu');
/** The message with every number in digits: "Two dosas" is "2 dosas". */
export const inDigits = (message: string): string => (
  hundredsInDigits(plain(message)).replace(NO_NUMBER, ' ').replace(new RegExp(`${START}${N}(?![\\p{L}\\p{M}\\p{N}])`, 'gu'), (word) => String(valueOf(word)))
);
/** Every number in the message, in digits or as a word. */
export const numbersIn = (message: string): number[] => (
  [...read(message).replace(NO_NUMBER, ' ').matchAll(new RegExp(`${START}${N}(?![\\p{L}\\p{M}\\p{N}])`, 'gu'))].map(([, word]) => valueOf(word!))
);
/** The message says this number at all: "just one for me". Then taking dishes away down to it is the user's own wish. */
export const namesNumber = (message: string, quantity: number): boolean => numbersIn(message).includes(quantity);

const SWAPS = /(?<!\p{L})(?:swap\p{L}*|switch\p{L}*|replac\p{L}*|chang\p{L}*|exchang\p{L}*|instead|rather|badal\p{L}*|jagah|badulu|maar?ch\p{L}*|बदल|जगह|మార్చ|బదులు)/u;
/** "Add a lassi", "just a single dosa": one. "A milder one", "a bit less" and "swap it for a dosa" are no number. */
const ONE_DISH = /(?<!\p{L})an? (?!(?:bit|little|lot|less|more|different|similar|bigger|smaller|\p{L}+er)(?!\p{L}))\p{L}/u;
/**
 * The user leaves the number open when one dish takes the place of another: "swap it for something mild", "with the same quantity".
 * A price or a time is no such number, and the number of the old dish is the same as none.
 */
export const leavesNumber = (message: string, before: number, limits: (number | undefined)[]): boolean => (
  !CONDITION.test(plain(message)) && !/(?<!\p{L})(?:fewer|as many|single)(?!\p{L})/u.test(plain(message))
  && (SWAPS.test(plain(message)) || !ONE_DISH.test(plain(message).replace(NO_NUMBER, ' ')))
  && numbersIn(message).every((number) => number === before || number > MAX_QUANTITY || limits.includes(number))
);

const PORTIONS = 'portions?|servings?|plates?|pieces?|helpings?|units?|x|×|#s?|प्लेट|पीस|ప్లేట్(?:లు)?|పీస్(?:లు)?';
const MONEY = '(?:₹|rs\\.?|inr)';
const MONEY_AFTER = '(?:rupees?|rs|inr|bucks|rupaye|rupay|रुपये|रुपए|रूपये|रु|రూపాయల?లు?|రూ)';
/** Below this a bare number may be a spice level, a rating or a number of dishes. */
const BARE_MONEY = 60;
/** The sums in rupees that a text names. "3,264" alone is one too, "within 90 minutes" is none. `bare` false: only those with ₹ or a word for it. */
export const sumsIn = (text: string, bare = true): number[] => (
  [...plain(text).matchAll(new RegExp(`(?<![\\p{L}\\p{N}.])(${MONEY})? ?(\\d+(?:\\.\\d+)?)(?!\\d|\\.\\d)( ?${MONEY_AFTER}(?![\\p{L}\\p{M}]))?(?! ?(?:min|मिनट|నిమిష|km|kcal|cal|gram|g\\b|ml|%|percent))`, 'gu'))]
    .filter(([, before, value, after]) => before || after || (bare && Number(value) >= BARE_MONEY)).map(([, , value]) => Number(value))
);
/** The minutes that a text names. */
export const minutesIn = (text: string): number[] => [...plain(text).matchAll(/(\d+) ?(?:min|मिनट|నిమిష)/gu)].map(([, value]) => Number(value));
const countsIn = (text: string, pattern: string): number[] => (
  [...withDigits(text).replace(/(?<!\p{L})(?<!(?:every|each|any|no|not an?) )(?:an? )?single(?!\p{L})/gu, '1').replace(NO_NUMBER, ' ').matchAll(new RegExp(pattern, 'gu'))].map((found) => valueOf(found.slice(1).find(Boolean)!))
);
/** The numbers of portions that a text names: "twelve portions", "2 x". `#` stands for the name of a dish. */
export const portionsIn = (text: string): number[] => countsIn(text, `${START}${N} ?(?:more |large |full |extra )?(?:${PORTIONS})(?![\\p{L}\\p{M}])`);
/** The number that the cart is said to hold: "the quantity has been changed from three to one", "your cart to just 1". "The cart total is 816" is none. */
export const cartCountsIn = (text: string): number[] => countsIn(text, `${START}(?:cart|quantity|qty|number of (?!dish|item)\\p{L}+)(?:`
  + `(?: (?:has|have|been|is|was|now|then|also|already|again|back|down|up|changed|set|updated|reduced|lowered|increased|raised|cut|adjusted))*(?: from ${N.replace('(', '(?:')})? to(?: (?:just|only))* ${N}${END}`
  + `|(?: (?:has|have|been|is|was|now|then|also|already|again|back|down|up|at|=|only|just))* ${N}${END}(?! (?:dish|item|kitchen|restaurant|place|order|bill|people|person|guest)))`);
/** Beside these words a price for one may be another order: "₹272 for one plate instead of ₹816". */
const CHANGED = /(?<!\p{L})(?:instead|rather|down from|chang|mak|made|reduc|lower|cut|set |updat|switch|swap)/u;
/** Takes out "₹272 for one plate" and "one plate is ₹272", where 272 is a price of the bill. */
export const withoutUnitPrices = (text: string, prices: number[]): string => [
  `(\\d+)(?: ?${MONEY_AFTER})? (?:for|per) (?:${NUMBERS[0]}|1|an?|each|a single) (?:${PORTIONS})(?![\\p{L}\\p{M}])`,
  `${START}(?:${NUMBERS[0]}|1|a single) (?:${PORTIONS}) (?:(?:is|costs|ka|ki|का|की) )?(?:${MONEY} ?)?(\\d+)(?!\\d)`,
].reduce((left, words) => (CHANGED.test(text) ? left : left.replace(new RegExp(words, 'gu'), (all: string, price: string) => (prices.includes(Number(price)) ? ' ' : all))), text);
