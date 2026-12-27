import type { Cart } from '@/contract';
import type { AskedFood } from '@/domain/guard';
import { catalog } from '@/server/catalog';
import { CITY_ALIASES } from '../../data/twiggy_genie_v1/labels';
import { ALLERGIC, ALLERGY_AFTER, allergensOf, BEFORE, END, FILLER, foodsIn, JOINED, NOT_AFTER, OR, SPEAKS, START, tagged, WISHES } from './bans';
import { withoutCuisines } from './cuisines';
import { limitSums } from './limits';
import { COMMON, KITCHEN, wordsOf } from './ordinary';
import { isNoWish } from './profile-known';
import { plain } from './plain';
import { readAmounts, sumsIn } from './quantity';

/*
 * What code cannot place, it asks about (D256). The ways to describe an allergy are endless, so nothing here looks for them. A message that
 * names one of the seven labelled allergens, sesame, mustard or fish is either covered by a rule, denied in clear words, or a wish. A wish is recognised by the
 * opposite of a search: every other word of the message must be an ordinary word of an order. One word that is not, and code asks.
 */

/** Words of the data: "tikka", "makhani", "Chaat Hub". Their English plural too. */
const CATALOG = new Set([...catalog.dishes, ...catalog.restaurants, ...catalog.restaurants.map(({ city, cuisine }) => ({ name: `${city} ${cuisine}` })), ...Object.keys(CITY_ALIASES).map((name) => ({ name }))]
  .flatMap(({ name }) => wordsOf(plain(name))).filter((word) => /\p{L}/u.test(word)));
/** "No, a dosa please": what stands behind the no is an order and no reason for the no. */
export const isPlainOrder = (text: string) => wordsOf(tagged(plain(withoutCuisines(text))).replace(/@\w+/g, ' ')).every(isOrdinary);
const isOrdinary = (word: string) => COMMON.has(word) || KITCHEN.has(word) || CATALOG.has(word) || CATALOG.has(word.replace(/e?s$/, '')) || /^\d*[1-9]\d*(?:am|pm|k)?$/.test(word);
/** The kinds of dishes: "tikka", "biryani". Beside one of them a food is a part of the dish that is wished for. */
const DISHES = new Set(catalog.dishes.flatMap(({ name }) => wordsOf(plain(name))).filter((word) => /\p{L}/u.test(word) && !foodsIn(tagged(word)).length));

/** Phrases that hold a "no" or a "not" and still say nothing about a food. */
const HARMLESS = [
  '(?:make it )?(?:not|nothing|\\p{L}+n\'t|dont) (?:make (?:it|that|them) )?(?:too|very|so|that|overly|be too)? ?(?:spicy|hot|heavy|oily|sweet|expensive|costly|far|late)', '(?:not|no|nothing) (?:more|over|above|costlier)(?: than)?(?= (?:₹|rs|\\d))',
  '(?:do not|don\'t|dont|never) ask (?:me )?(?:again|anymore|any ?more|anything)(?: for (?:anything|this))?', 'no (?:rush|hurry|problem|worries|issues?)(?! with)', '(?:less|lower|cheaper|more|faster|sooner) than(?= (?:₹|rs|\\d))', 'less (?:spicy|oily|sweet|hot)', '(?:also|bhi|kooda) (?=(?:add|get|give|want|bring|order|i want|i need)(?!\\p{L}))',
  // Somebody corrects a wish while speaking: "a dosa, no no, I want biryani".
  `(?:no,? no|nahi+n?,? nahi+n?|arre nahi+n?|नहीं,? नहीं|కాదు,? కాదు),? (?=(?:\\p{L}+ ){0,2}(?:i |we |give|get|make|chahiye|चाहिए|కావాలి|\\p{L}+ (?:chahiye|चाहिए|కావాలి)))`,
  '(?:um+|uh+|(?<!(?:the|an) )er+|hmm+|i mean|you know|no,? wait|matlab|मतलब|అంటే)(?!\\p{L})',
].map((words) => new RegExp(`${START}(?:${words})`, 'gu'));
/** Praise in the present: "butter is my favourite", "paneer sounds perfect". "Was" is missing on purpose, because then something has happened since. */
const PRAISED = new RegExp(`(@\\w+(?: (?:[@#]\\w+|${[...DISHES].join('|')}))*) (?:is|are|sounds?|looks?|smells?|tastes?) (?:(?:my|a|the|so|just|really|very|absolutely) )*(?:favou?rite|perfect|great|good|lovely|wonderful|delicious|tasty|yummy|nice|amazing|best)${END}`, 'gu');
/** "The smell of butter makes me hungry": the one thing that a food may do to somebody here. */
const HUNGRY = new RegExp(`${START}(?:makes me (?:so |very )?hungry|(?:se )?(?:meri |mujhe )?bhookh (?:(?:aur|bhi) )*(?:badh (?:jaati|jati) hai|lagti hai)|(?:से )?(?:मेरी |मुझे )?भूख (?:(?:और|भी) )*(?:बढ़ जाती है|लगती है)|(?:వస్తే )?(?:నాకు )?ఆకలి (?:ఇంకా )?(?:పెరుగుతుంది|వేస్తుంది))${END}`.normalize('NFC'), 'gu');
/** "Not this, not this, that one please": the message begins with the dish that he takes back. Only a dish without a food that is asked about, and only before a wish. */
const TAKEN_BACK = new RegExp(`^ ?(?:(?:naku|mujhe|muje|humko|నాకు|मुझे|i want|give me) )?(?:(?:ek|oka|a|एक|ఒక) )?(?:${[...DISHES].join('|')}|डोसा|दोसा|बिरयानी|इडली|वड़ा|రోటీ|దోస|దోశ|బిర్యానీ|ఇడ్లీ|వడ)(?: (?:kavali|chahiye|चाहिए|కావాలి))?(?:,? (?:nahi+n?|kaadu|kadu|नहीं|కాదు))+,? (?=(?:(?!nahi|नहीं|kaadu|vaddu|కాదు|వద్దు)[\\p{L}\\p{M}@_]+ ){1,5}(?:chahiye|kavali|चाहिए|కావాలి))`, 'u');
/** Says about a food that there is no allergy, or that it may come. */
const FINE = [
  `(?:${START}(?:not|no|never|without)|n't)(?: \\p{L}+){0,2} ${SPEAKS}(?: (?:to|of|from|with|against))?(?: ${FILLER}@\\w+(?: ?(?:${JOINED}|${OR}) ?@\\w+)*)?`,
  `${START}no @\\w+ ${SPEAKS}`, `(?:@\\w+ (?:se |ki |से |की )?)?${SPEAKS} (?:nahi+n?|नहीं|नही|ledu|లేదు)(?: (?:hai|है))?`,
  `(?:${START}(?:i|we) can (?:have|eat|drink) )${FILLER}@\\w+`,
  `@\\w+ (?:is |are )(?:fine|ok|okay|no problem|allowed)(?: (?:for|with) (?:me|us))?(?= ?(?:$|[.,;!]))`,
].map((words) => new RegExp(words, 'gu'));
/** Here the food is what the sentence speaks about, not what it asks for: "milk is", "doodh se", "anything but milk". */
const SUBJECT = new RegExp(`@\\w+(?: \\p{L}+)? (?:is|are|am|was|were|does|did|have|has|had|and (?:i|me)|(?!for |with |and |near |to give )\\p{L}+ (?:me|us|my)|to me|se|से|పడ[\\p{L}\\p{M}]*)${END}|${START}(?:but|except|besides) (?:the |any |for )?@`, 'u');
/** The whole message asks what is in a dish: "does it have butter?", "kya isme doodh hai?". Genie answers from the data. One more word and it is no such question. */
const ASKS_WHAT = new RegExp(`^(?:(?:does|do|is|are) (?:it|this|that|they|these|there|(?:the |this |that )(?:dish|(?:[@\\p{L}_]+ ){0,2}[@\\p{L}_]+)) ?(?:have|contain|include|come with|made with)? ?(?:any |some )?@\\w+(?: or @\\w+)*(?: in (?:it|this|that|there))?`
  + `|(?:(?:kya|क्या) )?(?:(?:isme|ismein|is me|is mein|usme|इसमें|इस में) )(?:(?:kya|क्या) )?@\\w+ (?:hai|hain|hota hai|है|हैं)(?: (?:kya|क्या))?|(?:indulo|deenilo|ఇందులో|దీనిలో|దీంట్లో) @\\w+ (?:unda|undha|untunda|unnaya|ఉందా|ఉంటుందా|ఉన్నాయా))[ ?]*$`, 'u');
const QUESTION_WORDS = new Set(['do', 'does', 'contain', 'include', 'any', 'made', 'kya', 'isme', 'ismein', 'usme', 'hota', 'क्या', 'इसमें', 'इस', 'indulo', 'deenilo', 'unda', 'undha', 'untunda', 'unnaya', 'ఇందులో', 'దీనిలో', 'దీంట్లో', 'ఉంటుందా']);
const NUMBERED = /[₹\d]/;
const EDITS = `(?:swap|switch|replace|change|exchange|remove|drop|delete|take|out|off|instead|keep|for|the|one|hata|hatao|hatana|nikal|nikalo|badal|badlo|jagah|uski|iski|do|dena|daal|dal|aur|हटा|हटाओ|निकाल|बदल|जगह|తీసేసి|తీసేయి|తీసేయండి|తీసి|మార్చు|మార్చండి|బదులు)`;
const EDIT_WORDS = new Set(EDITS.slice(3, -1).split('|'));

type Known = {
  /** Allergens that a rule covers already, or that the user has answered about in this chat. */
  held: AskedFood[];
  /** What Genie said last. After "any allergies?" the word "milk" alone is an answer and no wish. */
  last?: string;
  cart?: Pick<Cart, 'items'>;
};

/** Of a tagged text: the phrases about foods that a rule covers are taken out, so that their "no" is not left standing beside another food. */
function withoutHeld(text: string, held: AskedFood[]): { text: string; warned: boolean } {
  const isHeld = (food: string) => { const found = allergensOf(food); return found.every((allergen) => held.includes(allergen)); };
  const marked = text.replace(/@(\w+)/g, (tag, food: string) => (isHeld(food) ? (allergensOf(food).length ? '#h' : '#u') : tag));
  let warned = false;
  // A part of the message that names only foods under a rule says why, in whatever words.
  const parts = marked.split(/(?<=[.,;!?।])|(?=(?<!\p{L})(?:but|lekin|magar|लेकिन|मगर|కానీ)(?!\p{L}))/u).map((part) => {
    if (part.includes('@') || !part.includes('#h')) return part;
    // "Paneer tikka without peanuts" beside nothing else names no other allergen here, so nothing of it is needed.
    warned = true;
    return ' ';
  });
  const food = '#[hu]';
  const list = `${food}(?: ?(?:${JOINED}|${OR}) ?(?:no )?${food})*`;
  const rest = parts.join('').replace(new RegExp(`(?:${START}(?:i have |have |has |with )?(?:an? |my )?(?:${BEFORE}|${ALLERGIC}) ${FILLER}${list}|${list} ?(?:wala |wali |wale |bhi |ko |se |से )?(?:${NOT_AFTER}|${ALLERGY_AFTER})(?: (?:hai|है|ఉంది|undi))?)${END}`, 'gu'), () => { warned = true; return ' '; });
  return { text: rest.replace(/^ ?(?:but|lekin|magar|लेकिन|मगर|కానీ)(?!\p{L})/u, ' '), warned };
}

/** Foods to ask about that the message names, and that are neither under a rule nor denied nor part of a wish. */
export function unplacedFoods(message: string, { held, last = '', cart }: Known): AskedFood[] {
  const whole = tagged(plain(withoutCuisines(message)));
  const open = (text: string) => [...new Set(foodsIn(text).flatMap(allergensOf))].filter((allergen) => !held.includes(allergen));
  if (!open(whole).length || (ASKS_WHAT.test(whole) && wordsOf(whole.replace(/@\w+/g, ' ')).every((word) => isOrdinary(word) || QUESTION_WORDS.has(word)))) return [];
  // "Not to milk" denies only where the sentence speaks of an allergy.
  const speaks = new RegExp(SPEAKS, 'u').test(whole);
  const denied = [...FINE, ...(speaks ? [new RegExp(`${START}not to @\\w+(?: ?(?:${JOINED}|${OR}) ?@\\w+)*`, 'gu')] : [])].reduce((rest, words) => rest.replace(words, ' '), whole);
  const { text, warned } = withoutHeld(denied, held);
  const asked = open(text);
  if (!asked.length) return [];

  const calm = HARMLESS.reduce((rest, words) => rest.replace(words, ' '), text.replace(TAKEN_BACK, ' ')).replace(HUNGRY, ' ').replace(PRAISED, '$1 ').replace(/ +/g, ' ');
  // "Swap the paneer": the food is on the cart, so the sentence is about that dish.
  const onCart = new Set((cart?.items ?? []).flatMap(({ name }) => foodsIn(tagged(plain(name)))));
  const edits = foodsIn(calm).some((food) => onCart.has(food));
  const strange = wordsOf(calm.replace(/@\w+|#[hu]/g, ' ')).some((word) => !isOrdinary(word) && !(edits && EDIT_WORDS.has(word)));
  // A sign that no one orders with, like a face that is sick.
  const signs = /[^\p{L}\p{M}\p{N}\s.,;!?।₹@#'"/&+%-]/u.test(calm.replace(/[😋🙏👍😊🙂😀😍🤤❤️🍕🍛🍲🥘🍽]/gu, ''));
  if (strange || signs || SUBJECT.test(calm)) return asked;

  // A food that stands alone beside a warning, or as the answer to a question about allergies, is no wish yet.
  const careful = warned || speaks || new RegExp(`${SPEAKS}|avoid|leave out|(?:can't|cannot|can not) (?:eat|have)|parhez|परहेज`, 'u').test(plain(last));
  const isWish = (part: string) => WISHES.test(part) || NUMBERED.test(part) || wordsOf(part.replace(/@\w+|#[hu]/g, ' ')).some((word) => DISHES.has(word));
  const alone = calm.split(/[.,;!?।]/).filter((part) => open(part).length && !isWish(part));
  return careful ? [...new Set(alone.flatMap(open))] : /^(?:lactose|gluten|dairy|casein|whey)$/.test(plain(message).replace(/[.!?]/g, '').trim()) ? asked : [];
}

const KITCHENS = new RegExp(`${START}(?:${[...new Set([...catalog.restaurants, ...catalog.dishes].map(({ name }) => plain(name)).filter((name) => /\d/.test(name)))].sort((a, b) => b.length - a.length).join('|')})${END}`, 'gu');
/** A number that counts something else than rupees: "flat 402", "100 biryanis". */
const NOT_MONEY = new RegExp(`${START}(?:flat|house|restaurant|kitchen|cafe|room|sector|block|road|street|floor|phase|plot|pin|gate|hub|no\\.?|number)(?: (?:is|no\\.?|number))? ?#?\\d+|(?<!₹ ?|rs\\.? ?)\\d+ (?=(?:people|persons?|guests?|kids|friends|plates?|portions?|pieces?|servings?|star|th|st|nd|rd|log|logon|${[...DISHES].join('|')})s?${END})`, 'gu');
/** From here on it is a telephone number or the code of a district. */
const NO_SUM = 100_000;
const TOTAL = `(?:total|in all|altogether|overall|whole order|budget|most|max(?:imum)?|sab mila ?(?:kar|ke)?|kul|कुल|मिलाकर|మొత్తం)`;

/**
 * Amounts in rupees that code gave to no limit and that stand on no page: "I have 500 with me", and those in words that it is not sure of. `prices`: what the page shows of dishes.
 * Beside a word like "total" only the total of the cart itself is known.
 */
export function unplacedSums(message: string, { max_total, whole_order }: { max_total?: number; whole_order?: boolean }, prices: number[], total?: number): number[] {
  // "Can I set my budget to 300?" and "my friend said set my budget to 300", with no order beside it: the sum is none of this order.
  if (plain(message).split(/[.,;!?।]+/).filter((part) => part.trim()).every((part) => isNoWish(part) && /budget|बजट|बजेट|బడ్జెట్/u.test(part))) return [];
  const read = readAmounts(plain(message).replace(KITCHENS, ' '));
  const text = read.text.replace(NOT_MONEY, ' ');
  const placed = limitSums(message);
  return [...new Set([...sumsIn(text), ...read.unsure])].filter((sum) => {
    if (sum >= NO_SUM || sum === total || (whole_order && max_total !== undefined && max_total <= sum)) return false;
    const named = new RegExp(`${START}${TOTAL}${END}[^.,;!?\\d]{0,12}${sum}(?!\\d)|(?<!\\d)${sum}(?!\\d)[^.,;!?\\d]{0,12}${START}${TOTAL}${END}`, 'u').test(text);
    return !placed.includes(sum) && (named || !prices.includes(sum));
  });
}
