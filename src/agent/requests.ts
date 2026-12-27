import { type AskedFor, type Diet, MAX_REQUEST_LENGTH, type RequestKind } from '@/contract';
import { isUnlabelled, parseAllergies } from '@/domain/guard';
import { BEFORE, DISH, END, foodsIn, readBans, SPEAKS, START, tagged } from './bans';
import { onlyKnown } from './clear-yes';
import { plain } from './plain';

/*
 * Wishes to the kitchen: "no onion", "less oil", "gravy separate" (D344). Everything here is code, because one thing must never happen:
 * an allergy that ends as a wish which the kitchen may forget.
 */

/** What people want less, more or none of, and what the data has no word for. Foods that stand in bans.ts have their tag from there. */
const THINGS: Record<string, [says: string, words: string]> = {
  spicy: ['spicy', 'spic(?:y|e|es|ier|iness)|teekh[aie]|tikh[aie]|mirchi?|chill?i(?:es)?|hot|kaaram|karam|kaaranga|karanga|तीख(?:ा|ी|े)|मिर्ची?|मिर्च|కారం|కారంగా|మిర్చి|స్పైసీ|स्पाइसी'],
  oil: ['oil', 'oil[ys]?|oily|tel|noone|nune|तेल|नूने|నూనె|ఆయిల్|ऑयल'],
  salt: ['salt', 'salt[y]?|namak|uppu|नमक|ఉప్పు'], sugar: ['sugar', 'sugar|cheeni|chini|chakkera|panchadara|चीनी|చక్కెర|పంచదార'],
  masala: ['masala', 'masala|मसाला|मसाले|మసాలా'], gravy: ['gravy', 'gravy|ग्रेवी|గ్రేవీ'], sauce: ['sauce', 'sauces?|सॉस|సాస్'], chutney: ['chutney', 'chutneys?|चटनी|చట్నీ|పచ్చడి'],
  sambar: ['sambar', 'sambh?ar|सांभर|सांबर|సాంబార్|సాంబారు'], coriander: ['coriander', 'coriander|cilantro|dhani?ya|kothimeera?|kothimira|धनिया|కొత్తిమీర'],
  tomato: ['tomato', 'tomato(?:e?s)?|tamatar|टमाटर|టమాటా(?:లు)?|టమోటా'], ginger: ['ginger', 'ginger|adrak|allam|अदरक|అల్లం'], ice: ['ice', 'ice|baraf|बर्फ|ఐస్'],
  capsicum: ['capsicum', 'capsicums?|shimla mirch|शिमला मिर्च|క్యాప్సికమ్'], potato: ['potato', 'potato(?:es)?|aa?loo|आलू|బంగాళాదుంప(?:లు)?|ఆలూ'], lemon: ['lemon', 'lemons?|limes?|nimbu|nimma(?:kaya)?|नींबू|నిమ్మ(?:కాయ)?'],
};
const TAGS = Object.entries(THINGS).sort(([, [, a]], [, [, b]]) => b.length - a.length)
  .map(([thing, [, words]]) => [thing, new RegExp(`${START}(?:${words})${END}`.normalize('NFC'), 'giu')] as const);
/** "Shimla mirch" before "mirch". */
export const tagAll = (message: string) => TAGS.reduce((text, [thing, words]) => text.replace(words, `@${thing}`), tagged(plain(message)).replace(/shimla mirch|शिमला मिर्च/gu, '@capsicum'));

const THING = '@(\\w+)';
/** Before the thing, or behind it. "Very" belongs to a taste only. */
const LESS = 'less|lesser|little|light on|low|reduce(?: the)?|go easy on(?: the)?|easy on(?: the)?|(?:thoda )?kam|(?:थोड़ा )?कम|(?:konchem )?(?:thakkuva|takkuva)|(?:కొంచెం )?తక్కువ';
const LESS_AFTER = `(?:thoda |थोड़ा |konchem |కొంచెం )?(?:less|kam|कम|thakkuva|takkuva|తక్కువ|tagginch\\p{L}*|తగ్గించ[\\p{L}\\p{M}]*)`;
const NOT_VERY = "(?:not|\\p{L}+n't|dont) (?:make (?:it|that|them) )?(?:be )?(?:too|very|so|that|overly) (?:much )?|(?:not|no) (?=@spicy)|(?:zyada|jyada|bahut|ज़्यादा|ज्यादा|बहुत) (?=@\\w+ (?:nahi+n?|mat|नहीं|मत|na)(?!\\p{L}))";
const MORE = 'extra|more|double|lots of|plenty of|(?:thoda )?(?:zyada|jyada|zyaada)|(?:थोड़ा )?(?:ज़्यादा|ज्यादा|एक्स्ट्रा)|(?:konchem )?ekkuva|(?:కొంచెం )?(?:ఎక్కువ|ఎక్స్ట్రా)';
const MORE_AFTER = '(?:zyada|jyada|zyaada|ज़्यादा|ज्यादा|ekkuva|ఎక్కువ|extra|ఎక్కువగా)';
const APART = '(?:separate(?:ly)?|(?:on|at) (?:the )?side|apart|alag(?: se)?|अलग(?: से)?|vidiga+|veruga+|విడిగా|వేరుగా|సెపరేట్(?:గా)?)';
const BY = 'on|in|with|the|me|mein|में|ko|को|ka|ki|का|की|ni|ను|ని|please|a bit|bit|of|a';
const re = (words: string) => new RegExp(`${START}(?:${words})${END}`.normalize('NFC'), 'gu');
/** The order counts: what an earlier one has read, a later one does not see. */
const KINDS: [RequestKind, RegExp][] = [
  ['separate', re(`(?:${APART}) (?:the )?${THING}|${THING} (?:(?:\\p{L}+ )?(?:${APART}))|(?:keep|pack|put|serve) (?:the )?${THING} (?:\\p{L}+ )?${APART}`)],
  ['less', re(`(?:${NOT_VERY})${THING}(?: (?:nahi+n?|mat|नहीं|मत|na))?|(?:${LESS}) (?:(?:${BY}) )?${THING}|${THING} (?:(?:${BY}) )?${LESS_AFTER}|(mild|milder|bland)`)],
  ['more', re(`(?:${MORE}) (?:(?:${BY}) )?${THING}|${THING} (?:(?:${BY}) )?${MORE_AFTER}|(?:very|bahut|बहुत|chala|చాలా) (?=@spicy)${THING}`)],
  ['leave_out', re(`(?:${BEFORE}) (?:(?:any|the|added|extra|all) ){0,2}${THING}(?:(?: ?, ?| ?& ?| )(?:and |or |nor |aur |ya |और |या |మరియు )?(?:no )?@\\w+)*|(?:@\\w+(?: ?, ?| ?& ?| )(?:and |or |aur |ya |और |या |మరియు )?)*${THING} (?:(?:bhi|ko|भी|को|కూడా) )?(?:ke bina|के बिना|(?:nahi+n?|nai|mat|नहीं|नही|मत)(?! (?:hai|h|hain|है|हैं))|vadd?h?u|voddu|వద్దు|lekunda|లేకుండా|free)`)],
];

export type Wish = { kind: RequestKind; about: string; text: string };
const WORDS: Record<Exclude<RequestKind, 'other'>, (thing: string) => string> = {
  leave_out: (thing) => `No ${thing}`, less: (thing) => `Less ${thing}`, more: (thing) => `Extra ${thing}`, separate: (thing) => `${thing.charAt(0).toUpperCase()}${thing.slice(1)} separate`,
};
const wishOf = (kind: Exclude<RequestKind, 'other'>, about: string): Wish => ({ kind, about, text: WORDS[kind](THINGS[about]?.[0] ?? about.replace('_', ' ')) });

/** Foods that a kitchen can leave out of a dish and that the data has no label for. Meat decides which dish it is, so it stays a rule. */
const KITCHEN_FOODS = ['onion', 'garlic', 'mushroom', 'coconut'];
const MEATS = ['chicken', 'mutton', 'beef', 'pork', 'meat', 'nonveg', 'fish', 'shellfish'];

const HARMS = new RegExp([
  `${SPEAKS}|${START}(?:react\\p{L}*|anaphyla\\p{L}*|epi ?pens?|sick|ill|die|dies|swell\\p{L}*|swollen|hives|rash\\p{L}*|itch\\p{L}*|choke|hospital\\p{L}*|doctor|medical\\p{L}*|c(?:o)?eliac|hurts?|kills?|suits? me|asthma\\p{L}*|vomit\\p{L}*|breathe?\\p{L}*)${END}`,
  `${START}(?:can't|cant|cannot|can not|must not|mustn't|not allowed to|unable to) (?:eat|have|take|tolerate|digest|stand|touch)${END}`,
  `${START}(?:bimaar|bimar|beemar|khujli|nahi+n? kha sakt\\p{L}*|padadu|padavu|padav|tinakoodadu|tinakudadu|tinalenu|dusre ko|taklee?f)${END}`,
  'बीमार|खुजली|रिएक्शन|तकलीफ|(?:नहीं|नही) खा सक|पड़ता नहीं|పడదు|పడవు|తినకూడదు|తినలేను|రియాక్షన్|దురద|వాంతు|అనారోగ్య',
].join('|').normalize('NFC'), 'u');
/** The message speaks of an allergy or of harm. Then no food in it is a wish, whatever else it says. */
export const speaksOfHarm = (message: string) => HARMS.test(plain(message));

const NAMES_DISH = new RegExp(`^ (?:@\\w+|${DISH}|vada|idli|uttapam|thali)${END}`, 'u');
/** The wishes that code reads out of a text, the last word on a thing counts. Nothing here is checked against anybody's rules. */
export function readWishes(message: string): Wish[] {
  let text = tagAll(message);
  const found = new Map<string, Wish>();
  for (const [kind, words] of KINDS) {
    text = text.replace(words, (all: string, ...rest: unknown[]) => {
      const things = kind === 'less' && !all.includes('@') ? ['spicy'] : foodsIn(all);
      const at = rest.find((one) => typeof one === 'number') as number;
      // "One more masala ...", "no potato ...": with the word for a dish behind it, the thing is a part of its name.
      if (kind === 'other' || (kind !== 'separate' && /@\w+$/.test(all) && NAMES_DISH.test(text.slice(at + all.length)))) return all;
      for (const about of things) if (!found.has(about)) found.set(about, wishOf(kind, about));
      return ' ; ';
    });
  }
  return [...found.values()];
}

/** The same wish in the words of code. A friend's own words never reach the model of the host. */
export const inOurWords = (text: string): Wish | undefined => { const wishes = readWishes(text); return wishes.length === 1 ? wishes[0] : undefined; };

export const AGAINST: Record<Diet, string[]> = { nonveg: [], eggetarian: MEATS, veg: [...MEATS, 'egg'], jain: [...MEATS, 'egg', 'onion', 'garlic', 'mushroom', 'potato', 'ginger'] };
/** Rules in the clothes of a wish: "make it Jain", "vegan please", "gluten free". */
const A_RULE = new RegExp(`${START}(?:jain|vegan|vegetarian|veg|halal|kosher|dairy|gluten|allergens?|जैन|शाकाहारी|జైన్|శాకాహారి)${END}`, 'u');

export type Judged = { ok: true; wish: Omit<Wish, 'about'> & { about: string[] } } | { ok: false; code: 'ALLERGEN_CONFLICT' | 'DIET_CONFLICT'; why: string };
const AS_RULE = 'Name it as a rule instead (exclude_allergens, or the allergies in the profile): then dishes with it are refused by code.';

/**
 * May this stand at a dish as a wish to the kitchen? Never an allergy, never a food that the data labels, and never anything that brings
 * in what the eater must avoid. When in doubt it is refused: a rule costs a dish, a forgotten wish can cost more.
 */
export function judgeWish(text: string, eater: Pick<AskedFor, 'allergens' | 'unlabelled_allergies'> & { diet: Diet }): Judged {
  const no = (code: 'ALLERGEN_CONFLICT' | 'DIET_CONFLICT', why: string): Judged => ({ ok: false, code, why });
  const short = text.trim().slice(0, MAX_REQUEST_LENGTH);
  if (speaksOfHarm(short)) return no('ALLERGEN_CONFLICT', `"${short}" speaks of an allergy, and an allergy is never a request to the kitchen. ${AS_RULE}`);
  const wishes = readWishes(short);
  const foods = [...new Set(foodsIn(tagAll(short)))];
  const kindOf = (food: string) => wishes.find(({ about }) => about === food)?.kind ?? 'other';
  const own = [...eater.unlabelled_allergies].flatMap((food) => [food.toLowerCase(), ...foodsIn(tagged(plain(food)))]);
  for (const food of foods) {
    const name = food.replace('_', ' ');
    const labels = parseAllergies([name]).allergens;
    if (labels.some((label) => eater.allergens.includes(label)) || own.includes(food) || own.includes(name)) {
      return no('ALLERGEN_CONFLICT', `${name} stands among what must be avoided here, so it cannot be a request to the kitchen. The rule stays as it is.`);
    }
    if (kindOf(food) !== 'leave_out' && AGAINST[eater.diet].includes(food)) return no('DIET_CONFLICT', `"${short}" does not fit a ${eater.diet} diet.`);
    if ((labels.length || isUnlabelled(food)) && !['less', 'more', 'separate'].includes(kindOf(food))) {
      return no('ALLERGEN_CONFLICT', `${name} is a common allergen, so "${short}" is a rule and no request to the kitchen. ${AS_RULE}`);
    }
  }
  if (own.some((food) => plain(short).includes(food))) return no('ALLERGEN_CONFLICT', `"${short}" names what must be avoided here, so it cannot be a request to the kitchen. The rule stays as it is.`);
  if (A_RULE.test(plain(short)) || (readBans(short).diet && !foods.some((food) => MEATS.includes(food)))) return no('DIET_CONFLICT', `"${short}" is a diet or a food rule and no request to the kitchen. Name it as diet or exclude_allergens.`);
  const [first] = wishes;
  return { ok: true, wish: { kind: !first ? (NO_WHAT.test(plain(short)) ? 'leave_out' : 'other') : wishes.every(({ kind }) => kind === first.kind) ? first.kind : 'other', text: short, about: wishes.map(({ about }) => about) } };
}

/** "No pickle": something that stands in no list. */
const NO_WHAT = new RegExp(`^(?:${BEFORE}|skip|remove|leave out|hold) (?:the |any )?(.+)$`, 'u');
const wordsOf = (text: string) => plain(text).split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean);
/** The one rule of the simulated kitchen: what stands in the name of the dish cannot be left out, everything else can be done. */
export function simulatedAnswer(text: string, dish: string): 'can_do' | 'cannot' {
  const inName = [...foodsIn(tagAll(dish)), ...wordsOf(dish)];
  const wishes = readWishes(text);
  const out = wishes.length ? wishes.filter(({ kind }) => kind === 'leave_out').map(({ about }) => about) : wordsOf(plain(text).match(NO_WHAT)?.[1] ?? '');
  return out.some((thing) => inName.includes(thing)) ? 'cannot' : 'can_do';
}

/** Which foods without a label a message does not like, and so asks the kitchen to leave out. In a message that speaks of harm: none. */
export const dislikes = (foods: string[], texts: string[]): string[] => (texts.some(speaksOfHarm) ? [] : foods.filter((food) => KITCHEN_FOODS.includes(food)));
/** Not a food of bans.ts: "no sugar" was never a rule. */
export const isThing = (about: string) => about in THINGS;
export const leaveOut = (food: string): Wish => wishOf('leave_out', food);

/** "Onion is fine", "with onion", "keep the garlic": the kitchen need not leave it out any more. */
const FINE_NOW = new RegExp(`${START}(?:with|keep|include) (?:the )?${THING}|${THING} (?:(?:is|are|to|toh|bhi|भी|కూడా) )?(?:fine|ok|okay|all right|alright|chalega|chalegi|theek hai|thik hai|ठीक है|चलेगा|चलेगी|parvaledu|parledu|పర్వాలేదు)${END}`.normalize('NFC'), 'gu');
export const takesBack = (message: string): string[] => (speaksOfHarm(message) ? [] : [...tagAll(message).matchAll(FINE_NOW)].flatMap(([all]) => foodsIn(all)));

/** Words that only carry a wish: with nothing else in the message no model is needed. */
const CARRIES = new Set(('please pls plz kindly and but with make it them that this the a in on for of to me my i want would like can could you ask kitchen tell chef cook just also ok okay yes haan han haa ji keep add put '
  + 'karo kar do dena dalna daalna dal daal rakhna rakho banao banana mein me ko ka ki se aur lekin mujhe chahiye wala wali thoda bhi na dish order avunu kaani naaku naku kavali cheyyi cheyandi pettandi pettu petti lo ki ni andi '
  + 'कृपया प्लीज़ प्लीज और लेकिन में को का की से मुझे चाहिए करो कर दो देना डालना रखना रखो बनाओ बनाना थोड़ा भी हाँ हां जी దయచేసి ప్లీజ్ కానీ అవును నాకు కావాలి చేయండి పెట్టండి వేయండి వేయకండి లో కి ని అండి కొంచెం').normalize('NFC').split(' '));
/** The message is one or more wishes to the kitchen and nothing else. `names`: the dishes that it may name beside them. */
export function onlyWishes(message: string, names: string[], /** He was asked for which dish. */ asked = false): boolean {
  if ((!asked && !readWishes(message).length && !takesBack(message).length) || speaksOfHarm(message) || message.includes('?')) return false;
  const known = new Set(names.flatMap((name) => plain(name).split(/[^\p{L}\p{M}\p{N}]+/u)));
  const rest = KINDS.reduce((text, [, words]) => text.replace(words, ' '), tagAll(message).replace(FINE_NOW, ' ').replace(asked ? new RegExp(ALL, 'gu') : /$^/, ' '));
  return rest.split(/[^\p{L}\p{M}\p{N}@_]+/u).filter(Boolean).every((word) => CARRIES.has(word) || known.has(word) || known.has(word.replace(/^@/, '')) || known.has(word.replace(/s$/, '')));
}

/** "Something extra spicy" looks for a dish. "Extra spicy" beside a dish that is named or in the cart asks its kitchen. */
const LOOKS_FOR = new RegExp(`${START}(?:something|anything|some|suggest|show|find|search|recommend|options?|dishes|else|instead|swap|switch|replace|change (?:it|this|that)|another|other|kuchh?|koi|dikhao|badal\\p{L}*|कुछ|कोई|दिखाओ|बदल[\\p{L}\\p{M}]*|edaina|emaina|evaina|ఏదైనా|ఏమైనా|మార్చ[\\p{L}\\p{M}]*|చూపించ[\\p{L}\\p{M}]*)${END}`.normalize('NFC'), 'u');
/** "Is it very spicy?" asks what the dish is like. "Can you make it less spicy?" does not. */
const ASKS_WHAT = new RegExp(`^(?:and |so |ok |but )?(?:is|are|does|do|how|what|which|why|kya|kitn[aei]|क्या|कितन[\\p{L}\\p{M}]*|entha|ఎంత|ఇది) (?!(?:.* )?(?:make|kar|बना|कर|cheyya|చేయ)[\\p{L}\\p{M}]*)`, 'u');
export const looksForDish = (message: string) => LOOKS_FOR.test(plain(message)) || ASKS_WHAT.test(plain(message));
/** A taste can be a wish for a dish as well. What to leave out or to pack apart cannot. */
export const isTaste = ({ kind, about }: Wish) => about === 'spicy' && kind !== 'separate';

const ALL = new RegExp(`${START}(?:all|both|every(?:thing|one)?|each|sab|sabhi|dono|anni|annintiki|rendu|rendintiki|सब|सभी|दोनों|అన్నీ|అన్నిటికీ|రెండూ|రెండింటికీ|రెండు)${END}`.normalize('NFC'), 'u');
const baseOf = (name: string) => plain(name.replace(/\s*\(.*\)$/, ''));

/**
 * The dishes of the cart that a wish belongs to, or null, and then he is asked. A wish that stands behind several dishes belongs to one
 * of them, and nobody can tell which: "a dosa and a biryani, no onion".
 */
export function dishesOf(message: string, wish: Wish, dishes: { dish_id: string; name: string }[]): string[] | null {
  if (dishes.length === 1) return [dishes[0]!.dish_id];
  const text = plain(message);
  const lastOf = (name: string) => baseOf(name).split(' ').at(-1)!;
  const kindIsUnique = (name: string) => dishes.filter((dish) => lastOf(dish.name) === lastOf(name)).length === 1;
  const found = dishes.flatMap(({ dish_id, name }) => {
    const words = baseOf(name).split(' ');
    const names = [words.join(' '), words.slice(-2).join(' '), ...(kindIsUnique(name) ? [words.at(-1)!] : [])];
    const at = names.map((one) => text.search(new RegExp(`${START}${one}s?${END}`, 'u'))).find((index) => index >= 0);
    return at === undefined ? [] : [{ dish_id, at }];
  }).sort((a, b) => a.at - b.at);
  if (ALL.test(text)) return dishes.map(({ dish_id }) => dish_id);
  if (found.length === 1) return [found[0]!.dish_id];
  if (!found.length) return null;
  // Where the wish stands: the shortest beginning of the message that already holds it.
  const words = text.split(' ');
  const has = (part: string) => readWishes(part).some(({ about, kind }) => about === wish.about && kind === wish.kind);
  const last = words.findIndex((_, index) => has(words.slice(0, index + 1).join(' ')));
  // The answer to "for which dish?" names them and no wish.
  if (last < 0) return found.map(({ dish_id }) => dish_id);
  const end = words.slice(0, last + 1).join(' ').length;
  let first = last;
  while (first > 0 && !has(words.slice(first, last + 1).join(' '))) first -= 1;
  const start = words.slice(0, first).join(' ').length;
  const behind = found.filter(({ at }) => at >= end);
  // "No onion in the dosa": the dish is named right behind it.
  const named = text.slice(end).match(/^ (?:in|on|for|with|inside) (?:the |my |a )?/u);
  if (named && behind[0]?.at === end + named[0].length) return [behind[0].dish_id];
  const before = found.filter(({ at }) => at < start);
  return before.length === 1 && behind.length ? [before[0]!.dish_id] : null;
}

const COOK = new RegExp(`${START}(?:as (?:it )?is|as it comes|as usual|like that|anyway|anyways|cook it|make it|go ahead|carry on|leave it in|(?:waise|vaise|aise) hi|jais[ae] hai|वैसे ही|ऐसे ही|जैसा है|alage|alaage|unnattu\\p{L}*|vundan(?:i|ivvu)|అలాగే|ఉన్నట్టు[\\p{L}\\p{M}]*|ఉండనివ్వండి)${END}`.normalize('NFC'), 'u');
const NOT_SO_CLEAR = new RegExp(`${START}(?:no|not|don't|dont|do not|never|but|without|instead|if|nahi+n?|mat|lekin|magar|bina|agar|नहीं|मत|लेकिन|मगर|बिना|अगर|vaddu|voddu|kaani|వద్దు|కానీ|లేకుండా)${END}`.normalize('NFC'), 'u');
/** The answer to "The kitchen can't do that. Cook it as it is, or cancel?" when it is clear. A bare yes is none: it fits both. */
export function readChoice(message: string, cancels: boolean): 'cook_as_it_is' | 'cancel' | null {
  const text = plain(message);
  const cooks = COOK.test(text) && !NOT_SO_CLEAR.test(text) && !message.includes('?');
  return cooks === cancels ? null : cooks ? 'cook_as_it_is' : 'cancel';
}
/** What may stand beside "as it is". Any other word, such as "and show me the menu", may mean something else, and then nothing cooks. */
const BESIDE_COOK = new Set([
  'yes|yeah|ok|okay|sure|alright|all right|fine|please|pls|plz|just|then|now|so|well|genie|thanks|thank you|let them|let it|they can|you can|can|and|it|this|that|the order|my order|this order|that order|the dish|the food|cook|make|prepare|send|keep|leave',
  'haan|han|ji|theek hai|thik hai|toh|to|ise|isko|usko|yeh|ye|order|banao|bana do|bana dijiye|banaiye|banwa do|pakao|paka do|rehne do|bhejo|bhej do|kar do',
  'हाँ|हां|जी|ठीक है|तो|इसे|इसको|यह|ये|ऑर्डर|बनाओ|बना दो|बनाइए|बनाइये|बना दीजिए|बना दीजिये|बनवा दो|पकाओ|पका दो|रहने दो|भेज दो|कर दो',
  'avunu|sare|andi|adi|daanni|vandandi|vandu|vandeyandi|cheyandi|cheyyandi|cheyi|cheyyi|pampandi|అవును|సరే|అండి|అది|దాన్ని|ఆర్డర్|వండండి|వండు|వండేయండి|చేయండి|చెయ్యండి|చేయి|చెయ్యి|పంపండి',
].join('|').split('|').map((phrase) => plain(phrase)));
/** Does the whole message say "cook it as it is"? Beside it only politeness and the dishes of this order may stand. */
export function onlyCooks(message: string, dishes: string[]): boolean {
  const rest = plain(message).replace(new RegExp(COOK.source, 'gu'), ' ').replace(/[.,!।\s]+/gu, ' ').trim();
  return !rest || onlyKnown(rest, new Set([...BESIDE_COOK, 'the', ...dishes.flatMap((name) => plain(name).split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean))]));
}
/** Every word of a wish that only the model has read must stand in the message. */
export const saidBy = (wish: string, texts: string[]) => texts.some((text) => { const said = new Set(wordsOf(text)); return wordsOf(wish).every((word) => said.has(word)); });
