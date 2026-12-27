import type { AskInput, Diet } from '@/contract';
import { type AskedFood, isUnlabelled, parseAllergies } from '@/domain/guard';
import { plain } from './plain';
import { N } from './quantity';

/** Everyday names of foods, and the English word that parseAllergies in domain/guard.ts sorts further. */
const FOODS: Record<string, string> = {
  tree_nuts: 'tree ?nuts?',
  peanuts: 'peanuts?|ground ?nuts?|(?:moo?ng|mung) ?(?:ph|f)al+i|singdana|palli(?:lu)?|verusanaga(?:lu)?|मू[ंँ]गफल(?:ी|ियाँ|ियां|ियों)|పల్లీ(?:లు|ల)?|పల్లి|వేరుశ[నె]*గ(?:లు|ల)?',
  nuts: 'nuts?|नट्स|నట్స్',
  cashew: 'cashews?|cashew ?nuts?|kaju|काजू|జీడిపప్పు', almond: 'almonds?|badam|बादाम|బాదం', walnut: 'walnuts?|akhrot|अखरोट', pistachio: 'pistachios?|pista|पिस्ता',
  dairy: 'dairy|lactose|curd|yogh?urt|dahi|cream|malai|butter ?milk|chh?aa?s|majjiga|whey|casein|perugu|दही|डेयरी|मलाई|छाछ|పెరుగు|డెయిరీ|డైరీ|మజ్జిగ|మీగడ', milk: 'milk|doodh|dudh|paal[au]|दूध|పాలు|పాల',
  cheese: 'cheese|चीज़?|చీజ్', paneer: 'paneer|panner|पनीर|పనీర్', butter: 'butter|makhan|मक्खन|వెన్న', ghee: 'ghee|neyyi|घी|నెయ్యి',
  egg: 'eggs?|and[ae]|omelett?es?|guddu|gudlu|अंड(?:ा|े|ों)|गुड्डू|గుడ్డు|గుడ్లు|గుడ్ల', gluten: 'gluten|ग्लूटेन|గ్లూటెన్', wheat: 'wheat|gehun?|maida|atta|godhumalu|गेहूँ|गेहूं|मैदा|आटा|आटे|గోధుమ(?:లు|ల)?|మైదా',
  soy: 'soya?|soya ?beans?|tofu|सोया|సోయా',
  shellfish: 'shell ?fish|prawns?|shrimps?|crabs?|lobsters?|jhinga|jhinge|royyalu|झींग(?:ा|े)|రొయ్యలు|రొయ్యల|పీతలు|పీత',
  fish: 'fish|machh?l?i|chepalu|मछली|చేప(?:లు)?', sesame: `sesame|nuvvulu|til(?! ?(?:\\d|(?:${N}|the|then|now|late|midnight|noon|morning|evening|tonight|tomorrow|today|i|we|my|it)(?!\\p{L})))|तिल|నువ్వులు`, mustard: 'mustard|sarson|सरसों|ఆవాలు',
  onion: 'onions?|pyaa?j?z?|ullipaya(?:lu)?|प्याज़?|ఉల్లిపాయ(?:లు)?', garlic: 'garlic|la[hs]+un|lehsun|vellulli|लहसुन|వెల్లుల్లి', mushroom: 'mushrooms?|मशरूम|పుట్టగొడుగులు',
  coconut: 'coconut|nariyal|kobbari|नारियल|కొబ్బరి', chicken: 'chicken|murgh?|चिकन|చికెన్', mutton: 'mutton|मटन|మటన్', beef: 'beef', pork: 'pork',
  meat: 'meat|gosht|maa?ns|mamsam|मांस|మాంసం', nonveg: 'non[ -]?veg(?:etarian)?|नॉन ?वेज|నాన్ ?వెజ్',
};
export const START = '(?<![\\p{L}\\p{M}\\p{N}])';
export const END = '(?![\\p{L}\\p{M}\\p{N}])';
/** Telugu puts the "with", "to" or "because of" behind the word: పాలతో, గుడ్డుకి. */
const CASE = '(?:తో|లో|ను|ని|కు|కి|వల్ల)?';
const word = (alternatives: string) => new RegExp(`${START}(?:${alternatives})${CASE}${END}`, 'giu');
const ALIASES = Object.entries(FOODS).map(([food, names]) => [food, word(names)] as const);

export const BEFORE = "(?:no|without|w/o|avoid|exclud(?:e|ing)|(?:do not|don't|dont|can't|cant|cannot|can not|never|won't) (?:want|eat|have|like|add|put|take|include)|bina|बिना)";
export const ALLERGIC = "(?<!not |n't |no longer )(?:allergic|intolerant) (?:to|of)|(?<!no |not an |any )(?:allergy|intolerance) (?:to|of|from)";
export const NOT_AFTER = "(?:ke bina|के बिना|(?:nahi+n?|nai|नहीं|नही|mat|मत)(?! (?:hai|h|hain|mila|aaya|है|हैं|मिला))|vadd?h?u|voddu|వద్దు|lekunda|లేకుండా|[- ]?free)";
export const ALLERGY_AFTER = '(?:(?:se |ki |की |से )?(?:allergy|allergies|allergic|intolerant|intolerance|एलर्जी|అలర్జీ|ఎలర్జీ))';
/** Words that can make a restriction refer to one dish. A nut stays banned in every dish. */
export const DISH = 'masala|curry|rice|fried|biryani|bhaji|pav|puri|dosa|tikka|roll|fry|noodles|makhani|paratha|naan|kulcha|sandwich|burger|pizza|shake|salad|soup|bowl|chilli|65';
const ALWAYS = new Set(['peanuts', 'nuts', 'tree_nuts', 'shellfish', 'gluten']);
export const OR = '(?:or|nor|and no|ya|या|లేదా|leda)';
const AND = '(?:and|aur|और|mariyu|మరియు|&|\\+|,|/)';
/** Only between two foods of an allergy. "Paneer along with gluten free naan" refuses no paneer. */
export const JOINED = `(?:plus|as well as|along with|together with|in addition to|${AND})`;
/** "Nut allergy, dairy too". */
const ADDED = /@(\w+) (?:too|also|as well|bhi|kooda|भी|కూడా)(?=$|[.,;!?])/gu;
/** "Avoid anything with dairy", "allergic to the following". */
export const FILLER = '(?:(?:any|the|added|extra|all|my|both|following|kinds? of|anything|food|dishes|things|products|with|containing) ){0,4}';

/** Labelled foods by their sound, one spelling each. "Makkhan", "makhkhan" and "panneer" are typed in too many ways to list them. */
const BY_SOUND: Record<string, string> = {
  butter: 'butter makhan मक्खन माखन వెన్న', paneer: 'paneer पनीर పనీర్', cheese: 'cheese', milk: 'doodh दूध', dairy: 'yoghurt malai lactose मलाई పెరుగు', ghee: 'neyyi నెయ్యి',
  peanuts: 'peanut peanuts mungfali मूंगफली పల్లీలు', cashew: 'kaju cashew cashews काजू జీడిపప్పు', almond: 'badam almond almonds बादाम బాదం', walnut: 'akhrot walnuts अखरोट', pistachio: 'pista पिस्ता',
  gluten: 'gluten', wheat: 'maida gehun मैदा गेहूं', soy: 'soya सोया సోయా', shellfish: 'jhinga prawn prawns shrimp shrimps झींगा రొయ్యలు', egg: 'अंडा గుడ్డు',
};
const [LONG, SHORT] = ['ीूेोఖఘఛఝఠఢథధఫభీూేోखघछझठढथधफभ', 'िुेोకగచజటడతదపబిుెొकगचजटडतदपब'].map((letters) => [...letters]) as [string[], string[]];
/** Double letters, long vowels and breathed sounds fall away. */
const soundOf = (word: string) => word.normalize('NFC').replace(/ph/g, 'f').replace(/([bcdgjkt])h+/g, '$1').replace(/e{2,}/g, 'i').replace(/o{2,}/g, 'u')
  .replace(/[़्్ँं]/gu, '').replace(/./gu, (letter) => SHORT[LONG.indexOf(letter)] ?? letter).replace(/(.)\1+/gu, '$1');
const SOUNDS = new Map(Object.entries(BY_SOUND).flatMap(([food, words]) => words.split(' ').map((one) => [soundOf(one), food] as const)));
/** A house sounds like butter. */
const NO_FOOD = new Set(['makaan', 'मकान']);

/** Every food of the lists as `@name`, whatever its language and spelling. */
export function tagged(text: string): string {
  return ALIASES.reduce((rest, [food, names]) => rest.replace(names, `@${food}`), text).replace(/@tree_@nuts/g, '@tree_nuts')
    .replace(/(?<![\p{L}\p{M}\p{N}@_#])[\p{L}\p{M}]+(?![\p{L}\p{M}\p{N}_])/gu, (one) => { const food = NO_FOOD.has(one) ? undefined : SOUNDS.get(soundOf(one)); return food ? `@${food}` : one; });
}
/** What Genie asks about when he reads this tag: the labelled allergens, or a common allergy without a label. None for any other food. */
export const allergensOf = (food: string): AskedFood[] => (isUnlabelled(food) ? [food] : parseAllergies([food.replace('_', ' ')]).allergens);

export const foodsIn = (text: string) => [...text.matchAll(/@(\w+)/g)].map(([, food]) => food!);

/** Foods named after "no", "without", "allergic to". Later ones after a comma or "and" may start a new wish: "no peanuts, paneer please". */
function listAfter(text: string, start: string, isAllergy: boolean): string[] {
  const found: string[] = [];
  const first = new RegExp(`${START}(?:${start}) ${FILLER}@(\\w+)`, 'gu');
  for (const match of text.matchAll(first)) {
    let food = match[1]!;
    let rest = text.slice(match.index + match[0].length);
    // "no peanut allergy" says there is none.
    if (!isAllergy && new RegExp(`^ ?${ALLERGY_AFTER}`, 'u').test(rest)) continue;
    for (;;) {
      if (isAllergy || ALWAYS.has(food) || !new RegExp(`^ (?:@\\w+ )?(?:${DISH})${END}|^ @`, 'u').test(rest)) found.push(food);
      const next = rest.match(new RegExp(`^ ?(${OR}|${isAllergy ? `${JOINED}(?: (?:also|even|to|as well as|plus))*` : `as well as|along with|together with|${AND}`}) ?(?:no )?@(\\w+)`, 'u'));
      if (!next) break;
      rest = rest.slice(next[0].length);
      const sure = isAllergy || new RegExp(`^${OR}$`, 'u').test(next[1]!) || /no @/.test(next[0]);
      if (!sure && !new RegExp(`^ ?(?:$|[,.;!)]|${OR}${END}|${AND} ?(?:no )?@)`, 'u').test(rest)) break;
      food = next[2]!;
    }
  }
  return found;
}

/** "peanut free", "moongfali nahi", "palli vaddu", "nut allergy", also as a list: "gluten and dairy free". */
function listBefore(text: string, isAllergy: boolean): string[] {
  const list = `((?:@\\w+ ?(?:${isAllergy ? JOINED : AND}|${OR}) ?)*@\\w+)`;
  const found: string[] = [];
  for (const match of text.matchAll(new RegExp(`(?<!${START}no )${list}(?: (?:wala|wale|wali|bhi|ko))? ?${isAllergy ? `${ALLERGY_AFTER}(?! (?:nahi+n?|नहीं|नही|ledu|లేదు))` : NOT_AFTER}${END}`, 'gu'))) {
    // "paneer, peanut nahi": only the last one is refused.
    const refused = isAllergy || / ?free$/.test(match[0]) ? match[1]! : match[1]!.split(',').at(-1)!;
    found.push(...foodsIn(refused));
  }
  return found;
}

export const SPEAKS = `${START}(?:allerg(?!en)\\p{L}*|allergens?(?= (?:are |is )?@)|intoleran\\p{L}*|एलर्जी|एलर्जिक|అలర్జీ|ఎలర్జీ)`;
/** "Not allergic to dairy", "no allergies", "allergy nahi hai", "dairy is fine". No food stands between the no and the allergy. */
const DENIED = [
  `(?:${START}(?:not|no|never|without)|n't)(?: \\p{L}+){0,2} ${SPEAKS}(?: (?:to|of|from|with|against))?(?: ${FILLER}@\\w+(?: ?(?:${JOINED}|${OR}) ?@\\w+)*)?`,
  `${START}no @\\w+ ${SPEAKS}`, `(?:@\\w+ (?:se |ki )?)?${SPEAKS} (?:nahi+n?|नहीं|नही|ledu|లేదు)`, `${START}not (?:to )?@\\w+(?: ?(?:${JOINED}|${OR}) ?@\\w+)*`,
  `@\\w+ (?:is |are )(?:fine|ok|okay|good|no problem|allowed)`,
].map((words) => new RegExp(words, 'gu'));
const IS_ALLERGY = new RegExp(SPEAKS, 'u');
/** "I want paneer", "eggs please": a wish and no warning. A clause that also warns stays. */
const WISH = 'want|(?<!(?:things|stuff|foods?|anything) )like|love|give|get|order|add|need|prefer|show|find|craving|chahiye|chaiye|kavali|चाहिए|కావాలి';
export const WISHES = new RegExp(`${START}(?:${WISH})${END}|@\\w+(?: \\p{L}+)? please`, 'u');
const WARNS = new RegExp(`${SPEAKS}|${START}(?:no|not|never|without|avoid\\p{L}*|\\p{L}+n't|dont|cant|careful|watch|note|sick|ill|react\\p{L}*|problem|trouble|bad|hurts?|kills?|die|nahi+n?|mat|नहीं|मत|vaddu|వద్దు)${END}`, 'u');
const ALLERGIC_TO = new RegExp(`${START}(?:${ALLERGIC}) `, 'u');
/** Here the sentence leaves the allergy and speaks of the meal: "and craving paneer", "so two naan", "change it to paneer". */
const TURN = new RegExp([
  `${START}(?:so|but(?! also)|hence|therefore|lekin|magar|${WISH}|crave|fancy|wish|looking|mood|bring|send|make|chang\\p{L}*|swap|switch|replace|try|pick|choose|suggest|recommend)${END}`,
  `(?:${START}(?:would|will|could|can|may|let me|is|are|am)|'(?:d|ll|m|s|re)) (?:\\p{L}+ )?(?:have|having|eat|eating|take|taking)${END}`,
  `${START}${N} (?:\\p{L}+ )?(?:${DISH})${END}`,
].join('|'), 'u');
/** "May have a reaction to milk" still speaks of the allergy. */
const HARM = new RegExp(`${SPEAKS}|${START}(?:react\\p{L}*|trouble|problems?|issues?|sick|ill|die|bad|badly|hurts?|kills?|swell\\p{L}*|hives|rash\\p{L}*)${END}`, 'u');
const A_DISH = new RegExp(`${START}(?:${DISH})${END}`, 'u');
const ADDED_TO = /(?<!\p{L})to @\w+/gu;
const ADDED_PLAIN = /(?<!\p{L})(?:also|plus|as well as) @\w+/gu;
/** "Nut allergy plus dairy", "egg allergy, plus a severe dairy one". Between them only words that describe an allergy. */
const BESIDE = new RegExp(`${ALLERGY_AFTER},? (?:and|plus|also|as well as|along with|together with|in addition to|aur) (?:(?:an?|my|also|even|another|to|very|severe|serious|strong|bad|mild|slight|\\p{L}+ly) ){0,4}@\\w+(?= one${END}|$|[.,;!])`, 'gu');

/**
 * Whatever joins the foods behind "allergic to", all up to a comma count: "eggs, and just as badly to dairy". A later one needs "to" or "also".
 * Once the talk has turned to the meal only "also to" names another. A missed allergy is worse than a dish too few.
 */
function namedAfter(tail: string, wanted: (text: string) => string[]): string[] {
  const found = foodsIn((tail.match(/also to @\w+/g) ?? []).join(' '));
  for (const [index, clause] of tail.split(',').entries()) {
    const turn = clause.match(TURN);
    const turned = turn && !HARM.test(clause.slice(turn.index));
    const told = turned ? clause.slice(0, turn.index) : clause;
    found.push(...(index ? foodsIn([...told.match(ADDED_TO) ?? [], ...told.split(A_DISH)[0]!.match(ADDED_PLAIN) ?? []].join(' ')) : wanted(told)));
    if (turned) break;
  }
  return found;
}
const ONLY_FOODS = new RegExp(`^(?:${JOINED}|${OR}|also|\\s|[.;!]|@\\w+)+$`, 'u');

/**
 * An allergy whose sentence no pattern above knows: "Allergies: dairy", "I have two: milk and eggs, both allergies". Every food in the
 * sentence then counts, or those right after it. Too strict costs one more message, too loose can hurt somebody.
 */
function unknownAllergies(sentences: string[], anyRule: boolean): string[] {
  const rest = sentences.map((sentence) => DENIED.reduce((left, words) => left.replace(words, ' '), sentence)
    // Of a wish only the word stays, so that what follows is not read as part of the allergy.
    .split(/(?<=,)/).map((clause) => (!WISHES.test(clause) || WARNS.test(clause) ? clause : ' want,')).join(''));
  return rest.flatMap((sentence, index) => {
    if (!IS_ALLERGY.test(sentence)) return [];
    const after = rest.slice(index + 1);
    const end = after.findIndex((next) => !ONLY_FOODS.test(next));
    const list = foodsIn(after.slice(0, end < 0 ? undefined : end).join(' '));
    const wanted = (text: string) => foodsIn(text.replace(new RegExp(`@(?!(?:${[...ALWAYS].join('|')})${END})\\w+ (?:@\\w+ )?(?:${DISH})${END}`, 'gu'), ' '));
    if (listAfter(sentence, ALLERGIC, true).length || listBefore(sentence, true).length) {
      const beside = (sentence.match(BESIDE) ?? []).filter((words) => !A_DISH.test(words));
      return [...sentence.split(ALLERGIC_TO).slice(1).flatMap((tail) => namedAfter(tail, wanted)), ...foodsIn(beside.join(' ')), ...[...sentence.matchAll(ADDED)].map(([, food]) => food!), ...list];
    }
    const here = wanted(sentence);
    if (here.length) return [...here, ...list];
    return list.length || anyRule ? list : wanted(rest.join(' '));
  });
}

const SELF = "(?:i am|i'm|im|we are|we're|main|mein|hum|nenu|memu|मैं|हम|నేను|మేము|(?:my )?diet(?: is)?)(?: (?:a|an|pure|strict|strictly|also|only))*";
const VEG = '(?:veg|vegetarian|shakahari|shaakahari|शाकाहारी|वेज|శాఖాహారి|శాకాహారి|వెజ్)';
const MEAL = '(?:food|meal|dinner|lunch|breakfast|snack|khana|only|hoon|hun|hu|hain|हूँ|हूं|खाना)';
/** Statements about the person or the whole meal. "veg biryani" is only the name of a dish. */
const IS_VEG = new RegExp(`${START}(?:${SELF} ${VEG}|(?:pure|only|strictly|strict|something) ${VEG}|${VEG} ${MEAL})${END}|(?:^|[,.;!] ?)${VEG} ?(?:$|[,.;!])`, 'u');
/** "kuch teekha veg chahiye", "veg under 300": nothing follows that could make it the name of a dish. */
const WANTED = '(?:chahiye|chahie|chaiye|kavali|kaavali|please|(?:under|below|within) ?(?:₹|rs\\.? ?)?\\d+|\\d+ ke andar|चाहिए|కావాలి)';
const VEG_WANTED = new RegExp(`${START}${VEG} ${WANTED}${END}`, 'u');
const MEAT = ['nonveg', 'chicken', 'mutton', 'meat', 'fish', 'shellfish', 'beef', 'pork'];
const IS_VEGAN = new RegExp(`${START}(?:${SELF} vegan|vegan ${MEAL}|only vegan)${END}|(?:^|[,.;!] ?)vegan ?(?:$|[,.;!])`, 'u');

const REFUSED = new RegExp(`${START}${BEFORE} ${FILLER}$`, 'u');
const FINE_AGAIN = new RegExp(`@(\\w+) (?:(?:is|are|to|toh|bhi) )?(?:fine|ok|okay|all right|alright|allowed|no problem|chalega|chalegi|chalta hai|theek hai|thik hai|ठीक है|चलेग[\\p{L}\\p{M}]*|parvaledu|parledu|పర్వాలేదు)${END}`, 'gu');
/**
 * Foods that a spoken message refused and then took back: "no onion, actually onion is fine". The last word on a food counts. Only for
 * speech, where people correct themselves in one breath. Next to an allergy nothing is ever taken back. "No peanuts okay" takes nothing
 * back: the food must have been named before, and no "no" may stand before the last one.
 */
export function takenBack(heard: string): string[] {
  const text = tagged(plain(heard));
  if (IS_ALLERGY.test(text)) return [];
  return [...text.matchAll(FINE_AGAIN)].filter(({ 0: { length }, 1: food, index }) => (
    foodsIn(text.slice(0, index)).includes(food!) && !REFUSED.test(text.slice(0, index)) && !foodsIn(text.slice(index + length)).includes(food!)
  )).map(([, food]) => food!.replace('_', ' '));
}

/** Clear food rules in one message. A dish name that contains a food ("peanut chutney dosa") is a wish and no rule. */
export function readBans(message: string): AskInput {
  const text = tagged(plain(message, '|'))
    // "Dairy: no" refuses it. Behind a food any other pause parts it from what follows, elsewhere a pause says nothing.
    .replace(/(@\w+) \| (?:no|none|never)(?= ?(?:$|[.,;!|]))/g, '$1 nahi').replace(new RegExp(`(@\\w+) \\|(?= (?:${NOT_AFTER}|${ALLERGY_AFTER}))`, 'gu'), '$1')
    .replace(/(@\w+)(?: \|)+/g, '$1,').replace(/(^|[.,;!?] )no \| (?!@)/g, '$1no, ').replace(/ ?\| ?/g, ' ').replace(/ ([,.;!?])/g, '$1').trim();
  // "Milk, eggs, and peanuts" is one list. In "no peanuts, and paneer" the comma may begin a wish.
  const oxford = new RegExp(`, ?(?=(?:${OR}|and|aur|और|mariyu|మరియు) (?:also |to )?@)`, 'gu');
  const sentences = text.split(/(?<=[.!?;।])\s*/).filter(Boolean)
    .map((sentence) => sentence.replace(oxford, (comma, at: number) => (IS_ALLERGY.test(sentence) || /@\w+, ?@\w+$/.test(sentence.slice(0, at)) ? ' ' : comma)));
  const sure = sentences.flatMap((sentence) => [...listAfter(sentence, BEFORE, false), ...listAfter(sentence, ALLERGIC, true), ...listBefore(sentence, true), ...listBefore(sentence, false)]);
  const found = new Set([...sure, ...unknownAllergies(sentences, sure.length > 0)]);

  let diet: Diet | undefined;
  if (/(?<!non[ -]?)(?<![\p{L}\p{M}])(?:jain|जैन|జైన్)(?![\p{L}\p{M}])/u.test(text)) diet = 'jain';
  else if (IS_VEG.test(text) || found.has('nonveg')) diet = 'veg';
  // "1 veg please and 1 chicken" is about one dish, not about the whole order.
  else if (VEG_WANTED.test(text) && !MEAT.some((food) => text.includes(`@${food}`) && !found.has(food))) diet = 'veg';
  else if (IS_VEGAN.test(text)) { diet = 'veg'; found.add('dairy').add('egg'); }
  else if (/(?<![\p{L}])(?:egg?[ei]tarian)(?![\p{L}])/u.test(text) || found.has('meat')) diet = 'eggetarian';
  found.delete('nonveg');
  found.delete('meat');
  const exclude_allergens = [...found].map((food) => food.replace('_', ' '));
  return { ...(diet && { diet }), ...(exclude_allergens.length && { exclude_allergens }) };
}
