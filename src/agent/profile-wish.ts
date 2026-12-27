import { CITIES, type City, type Diet, type Profile, type ProfileInput, profileInputSchema } from '@/contract';
import { freedBy, parseAllergies } from '@/domain/guard';
import { SPOKEN_CITIES } from '../../data/twiggy_genie_v1/labels';
import { allergensOf, END, foodsIn, readBans, START, tagged } from './bans';
import { languageWish } from './language-wish';
import { plain } from './plain';
import { everyWordKnown, HEDGED, isNoWish } from './profile-known';
import { inDigits, readAmounts } from './quantity';
import { isPlainOrder } from './unplaced';

/** What the user wants changed in his profile. `remove: 'all'` with `add` is a new list in place of the old one. */
export type Change = { city?: City; address?: string | null; diet?: Diet; add?: string[]; remove?: string[] | 'all'; budget?: number | null };
export type Field = 'city' | 'address' | 'diet' | 'foods' | 'budget';
export type Wish = {
  change: Change | null;
  /** Named without a value that can be saved: "change my address", "change my city to Goa". */
  wants: Field | null;
  /** What the message wishes for besides, or empty. */
  rest: string;
  /** A word stands beside the change that code does not know, so the user is asked first. */
  unsure?: true;
};

const W = '[\\p{L}\\p{M}]*';
const regex = (words: string) => new RegExp(words.normalize('NFC'), 'u');
const word = (words: string) => regex(`${START}(?:${words})${END}`);

const NOUN: Record<Field, string> = {
  city: `(?:city|town|sheha?r|shahar|sheher|nagara${W})${END}|(?:शहर|सिटी|నగర|సిటీ|ఊరు|ఊరి)${W}`,
  address: `(?:address|chirunama${W}|(?:mera|apna|naya) pata)${END}|(?:(?:मेरा|अपना|नया) पता|एड्रेस|చిరునామా|అడ్రస్)${W}`,
  diet: `(?:diet|food preference)${END}|(?:डाइट|डायट|आहार|డైట్|ఆహార)${W}`,
  foods: `(?:allerg(?!en)|intoleran)${W}|(?:foods?|things|ingredients) (?:that )?(?:i|to|i must) avoid${END}|avoid list${END}|(?:एलर्जी|అలర్జీ|ఎలర్జీ)${W}`,
  budget: `budget${END}|(?:बजट|बजेट|బడ్జెట్)${W}`,
};
/** Before what is changed, as in English. */
const CHANGES = 'forget|change|set|update|switch|make|put|add|include|save|remove|delete|drop|clear|erase|take|raise|increase|lower|reduce|bump|edit|correct|move';
/** Behind it, as in Hindi and Telugu. */
const CHANGED = `(?:badal${W}|badha${W}|ghata${W}|hata${W}|nikaa?l${W}|mita${W}|jod${W}|daa?l (?:do|dena|dijiye|lo)|daa?lo|likh${W}|rakh${W}|kar ?(?:do|dena|dijiye|lo|de|sakt[ei]|denge|doge)|karo|kariye|karna|set|change|update|save|delete|remove|add`
  + `|maa?rch${W}|th?eesey${W}|tolaginch${W}|cherch${W}|jodinch${W}|pett${W}|che(?:y|sey)${W}|penchu|penchandi|tagginch${W})${END}`
  + '|बदल|बढ़ा|घटा|हटा|निकाल|मिटा|जोड़|डाल (?:दो|दीजिए|देना|लो)|डालो|लिख|रख|कर (?:दो|दीजिए|दीजिये|देना|दें|लो|सकते|सकती|देंगे|दोगे)|करो|करें|कीजिए|सेट|सेव|अपडेट|మార్చ|తీసేయ|తీసివేయ|తొలగించ|చేర్చ|జోడించ|పెట్ట|పెంచ|తగ్గించ|చేయ|చెయ్య|చేసేయ|అప్డేట్|సెట్|సేవ్';
/** Words that make it more than a rule of this order, whatever stands beside them. */
const PROFILE = `(?:(?:my|the|in) profile|profile (?:mein|me|main|lo))${END}|(?:प्रोफ़ाइल|प्रोफाइल|ప్రొఫైల్)${W}`;
const FOR_GOOD = regex(`${START}(?:(?:from now on(?:wards)?|permanently|for good|ab se|aage se|hamesha ke liye|ika nunchi|ikapai|save(?! (?:money|some|time|rupees|on)${END}))${END}|${PROFILE}|(?:अब|आगे) से${END}|हमेशा के लिए|सेव|(?:ఇక|ఇప్పటి) (?:నుంచి|నుండి)|ఇకపై|సేవ్)`);
const MOVED = regex(`${START}(?:(?:(?:i|we) (?:have |just |recently )*|i've (?:just )?|we've )(?:moved|shifted|relocated)|(?:i|we) now live|shift (?:ho ga|hua|ayy)${W}|शिफ्ट|maaranu|మారాను|మారిపోయాను|మారాం)`);
/** "I moved to Goa". A new flat is no other city. */
const TO_A_PLACE = regex(`${MOVED.source} to (?!(?:a|an|the|my|our|another|new)${END})`);
/** No "hai" between them: "budget 500 hai, dosa daal do" tells the budget and changes the cart. */
const NO_IS = `(?:(?!${START}(?:hai|hain|undi|unnayi|है|हैं|ఉంది|ఉన్నాయి)${END}).)*`;
const LEAD = '(?:(?:up|down|the|my|our|all|of|saved|current|home|delivery|new|profile) )*';
const aboutOf = (field: Field) => (field === 'foods'
  ? regex(`${START}(?:(?:add|put|include|save|remove|delete|take|drop|erase|clear)${END} .{1,80}? (?:to|from|in|into|off|out of|on|as) (?:(?:my|the|list|of|saved) )*(?:${NOUN.foods}|profile${END})|(?:change|set|update|remove|delete|drop|clear|erase|forget) ${LEAD}(?:${NOUN.foods})|(?:${NOUN.foods})${NO_IS}${START}(?:${CHANGED})|(?:a|my) new (?:${NOUN.foods}))`)
  : regex(`${START}(?:(?:${CHANGES}) ${LEAD}(?:${NOUN[field]})|(?:my|the) ${LEAD}(?:${NOUN[field]}) (?:to|should be|has changed to|is now)${END}|(?:my|our) new (?:${NOUN[field]})|${field === 'city' ? `my city is .+ now${END}|` : ''}(?:${NOUN[field]})${NO_IS}${START}(?:${CHANGED}))`));
const ABOUT: Record<Field, RegExp> = { city: aboutOf('city'), address: aboutOf('address'), diet: aboutOf('diet'), foods: aboutOf('foods'), budget: aboutOf('budget') };
const FIELDS = Object.keys(ABOUT) as Field[];

const ALLERGY = '(?:allerg|intoleran|एलर्जी|అలర్జీ|ఎలర్జీ)';
/** "I am not allergic to peanuts any more", "ab mujhe moongfali se allergy nahi hai". */
const NO_MORE = regex(`${START}(?:no longer (?:have |an? |any )*(?:\\p{L}+ )?${ALLERGY}|(?:not|no|do not have|don't have|dont have)${END}.*${ALLERGY}.*${START}(?:any ?more|now)${END}|(?:ab|अब|ippudu|ఇప్పుడు|ika|ఇక)${END}.*${ALLERGY}.*${START}(?:nahi+n?|नहीं|नही|ledu|levu|లేదు|లేవు)${END})|n't (?:allergic|have).*${START}(?:any ?more|now)${END}`);
const aboutFoods = (part: string) => ABOUT.foods.test(part) || NO_MORE.test(part);
const TAKES_OUT = regex(`${START}(?:(?:remove|delete|drop|clear|erase|forget|take|hata${W}|nikaa?l${W}|mita${W}|th?eesey${W}|tolaginch${W})${END}|हटा|निकाल|मिटा|తీసేయ|తీసివేయ|తొలగించ)`);
/** Only a message that names nothing but the list takes all of it out. "Remove kiwi from my allergies" does not. */
const ALL_OUT = regex(`${START}(?:remove|delete|drop|clear|erase|forget) (?:(?:everything|from|all|my|the|of|saved) )*(?:${NOUN.foods})|^(?:(?:meri|mera|sab|sabhi|saari|मेरी|मेरा|सारी|सभी|naa|నా|అన్ని|please) )*(?:${NOUN.foods}) (?:(?:ko|list|को|అన్నీ) )*(?:${CHANGED})|${START}no (?:more )?(?:${NOUN.foods}) (?:any ?more|now)${END}`);
/** "From 300 to 500", "300 se 500 kar do": the value before it is the old one. */
const OLD_VALUE = regex(`${START}from .+? (?=to )|\\S+ (?:se|से|నుండి|నుంచి) `);
const NONE = regex(`${START}(?:(?:no|without) budget|budget nahi)${END}|${START}(?:बजट नहीं|బడ్జెట్ వద్దు)`);

const NOT_SO = regex(`${START}(?:do not|don't|dont|never) (?:ever )?(?:${CHANGES})${END}|${START}mat (?:badal|kar|hata|change|save|set)|(?:badal${W}|kar${W}|hata${W}|change|save) mat${END}|${START}मत (?:बदल|कर|हटा|जोड़)|(?:बदल|कर|हटा)${W} मत${END}|(?:మార్చ|తీసేయ|తొలగించ|చేర్చ|పెంచ|చేయ)(?:కు|కండి|వద్దు)${END}|(?:maa?rch|chey)(?:aku|akandi|oddu)${END}`);
const ONLY_ASKS = regex(`^(?:did|have|has|had|was|were|why|when|is|are|do|does|if|what|what's|who|where|which|how|agar|kya aapne|अगर|क्या आपने)${END}|${START}(?:if i|what if|agar|अगर|ఒకవేళ)${END}`);
const OTHERS = "(?:friend|wife|husband|brother|sister|mother|father|mom|mum|dad|son|daughter|kid|roommate|colleague|guest|dost|bhai|behen|restaurant|kitchen|पत्नी|दोस्त|भाई|స్నేహితు)";
const ANYBODY = FIELDS.map((field) => NOUN[field]).join('|');
/** "My friend's budget", "my friend is allergic to dairy". */
const NOT_HIS = regex(`${START}${OTHERS}${W}(?:'s|s')?(?: (?:ka|ki|ke|का|की|के))? (?:new )?(?:${ANYBODY})|${START}${OTHERS}${W} (?:is|are|has|have|ko|को|కి|ku)${END}`);
const HIS_OWN = regex(`${START}(?:my|mera|meri|mere|apna|apni|मेरा|मेरी|मेरे|अपना|अपनी|నా|naa) (?:own )?(?:profile|${ANYBODY})|${PROFILE}`);
/** For the order in the cart and no longer. */
const ONCE = word("(?:for|in|with) (?:this|the|my|today's) (?:order|meal|time)|this (?:time|order)|for now|just (?:today|now)|today|tonight|in total|total|is order|is baar|aaj|इस ऑर्डर|इस बार|आज|ఈ ఆర్డర్|ఈసారి|ఈ రోజు|ఈరోజు");

const CITY = CITIES.map((city): [City, RegExp] => [city, regex(`${START}(?:(?:${city.toLowerCase()}|${SPOKEN_CITIES[city].join('|')})(?:కి|కు|లో|ని|ను|గా)?)${END}`)]);
const citiesIn = (text: string): City[] => CITY.filter(([, names]) => names.test(text)).map(([city]) => city);

const NONVEG = regex(`${START}(?:non ?veg(?:etarian)?${END}|नॉन ?वेज|मांसाहारी|నాన్ ?వెజ్|మాంసాహార)`);
const DIET: [Diet, RegExp][] = [
  ['jain', regex(`${START}(?:jain${END}|जैन${END}|జైన్)`)], ['eggetarian', regex(`${START}(?:egg?[ei]tarian${END}|एगिटेरियन|ఎగ్గిటేరియన్)`)],
  ['veg', regex(`${START}(?:(?:pure )?veg(?:gie|etarian|an)?${END}|shakaha?ri${END}|शाकाहारी|वेज${END}|వెజ్|శాకాహార|శాఖాహార|shakaharam)`)],
];
function dietsIn(text: string): Diet[] {
  const other = text.replace(new RegExp(NONVEG.source, 'gu'), ' ');
  return [...DIET.filter(([, names]) => names.test(other)).map(([diet]) => diet), ...(NONVEG.test(text) ? ['nonveg' as const] : [])];
}
const DIET_WORDS = [...DIET.map(([, names]) => names), NONVEG].map((names) => new RegExp(`(?:${names.source})(?:ి|ం|ిగా|ంగా|గా|కి|కు|కి|లోకి)?${END}`, 'gu'));
const NOUNS = new RegExp(`${START}(?:${FIELDS.map((field) => NOUN[field]).join('|')}|${PROFILE})`.normalize('NFC'), 'gu');
/** The change and what it is about, taken out of the clause. What is left must be known. */
const withoutValues = (profile: Profile) => (text: string) => [...CITY.map(([, names]) => new RegExp(names.source, 'gu')), ...DIET_WORDS, NOUNS].reduce((left, names) => left.replace(names, ' '),
  profile.unlabelled_allergies.reduce((left, food) => left.replaceAll(food, ' '), text));
const isKnown = (clause: string, profile: Profile) => everyWordKnown(clause, withoutValues(profile));
/** "Set my budget to 300?" asks. "Can you set it to 300?" is a wish. */
const POLITE = regex(`^(?:(?:hey|hi|hello|genie|please|and|so)[ ,]+)*(?:can|could|will|would) you${END}`);
const asksAbout = (text: string, own: string[]) => (text.match(/[^.!?;।]+[?？]/gu) ?? []).some((sentence) => !POLITE.test(sentence.trim()) && own.some((part) => sentence.includes(part)));

const I_AM = regex(`${START}(?:i am|i'm|im|i only eat|we are|main|मैं|హూँ|నేను|nenu)${END}`);

/** "By 100", "1 lakh", "5k", "-5", "10%": no sum that can be saved as it stands. */
const NO_SUM = regex(`${START}by ${W}[₹\\d]|\\d ?(?:k|l|lakhs?|lacs?|crores?|percent|लाख|करोड़|లక్ష${W}|కోట్ల?${W})${END}|\\d ?%|${START}minus${END}`);
const RAISES = regex(`${START}(?:(?:raise|increase|bump|badha${W}|penchu|penchandi)${END}|बढ़ा|పెంచ)`);
const LOWERS = regex(`${START}(?:(?:lower|reduce|ghata${W}|tagginch${W})${END}|घटा|తగ్గించ)`);
/** Amounts in digits and in words. "Paanch sau kar do" is one here, because the budget stands beside it. */
function amountsIn(text: string): number[] {
  const { text: digits, unsure } = readAmounts(text);
  return [...new Set([...[...digits.matchAll(/(?<![\p{L}\p{N}.])\d+(?:\.\d+)?/gu)].map(([value]) => Number(value)), ...unsure])];
}
const foodTags = (text: string) => foodsIn(tagged(text)).filter((food) => food !== 'nonveg' && food !== 'meat');
const foodName = (tag: string) => tag.replace('_', ' ');

const NEXT = `(?:please|also|then|what|which|how|can|could|kuch|koi|कुछ|कोई|${CHANGES}|my|mera|meri|mere|apna|apni|मेरा|मेरी|मेरे|అలాగే|నా|naa|no|without|get|order|find|show|bring|search|suggest|recommend|i|i'm|i'd|mujhe|naku|मुझे|నాకు)${END}`;
const AND = `(?:,|${START}(?:and|aur|और|mariyu|మరియు|but|so|then|also)${END})`;
/** Not behind "Rs.", which belongs to its sum. */
const SENTENCES = /(?:(?<!(?<![\p{L}\p{M}])(?:rs|re|inr|रु|रू|రూ|no))\.|[!?;।])+(?:\s+|$)/gu;
const BREAKS = regex(`\\s*${AND}[\\s,]*(?:(?:and|aur|और|then|also)\\s+)?(?=${NEXT})`);
const EVERY_AND = regex(`\\s*${AND}[\\s,]*(?:(?:and|aur|और|then|also)\\s+)?`);
const split = (text: string, at: RegExp) => text.split(new RegExp(at.source, 'gu')).map((part) => part.trim()).filter(Boolean);
/** "Budget 300 kar do aur kuch meetha dikhao" is two wishes. "Peanuts and dairy" in a wish about foods is one. */
const partsOf = (text: string) => split(text, SENTENCES).flatMap((sentence) => split(sentence, BREAKS)).flatMap((part) => (aboutFoods(part) || (FOR_GOOD.test(part) && foodTags(part).length) ? [part] : split(part, EVERY_AND)));
/** "Remove dairy" in front of "and add egg to my allergies". */
const ONLY_FOODS = regex(`^(?:(?:please|also|add|put|remove|delete|drop|take|out|and|or|the|@\\w+)[ ,]*)+$`);
/** A rule and nothing else: "no peanuts", "i am vegetarian". */
const RULE = regex(`^(?:(?:no|without|i am|i'm|allergic|to|pure|and|vegetarian|veg|jain|eggetarian|vegan|@\\w+)[ ,]*)+$`);
/** Thanks and reasons need no answer of their own. Everything else that is left goes on to Genie. */
const NO_WISH = regex(`^(?:(?:please|pls|thanks|thank you|thx|ok|okay|hi|hello|hey|genie|yes|ji|andi|dhanyavaad|shukriya|धन्यवाद|शुक्रिया|ధన్యవాదాలు|my|naa|mera|నా|मेरा|it|that|this|too|also|now)[ ,]*)+$|^(?:because|since|as i|as we|kyunki|kyonki|क्योंकि|endukante|ఎందుకంటే)${END}`);

const JOIN = '(?:and|then|also|aur|और|mariyu|మరియు)';
/** From where on the address is over and the next wish begins. */
const AFTER_ADDRESS = new RegExp(`(?:\\s*[.;,!?।]\\s*(?:${JOIN}\\s+)?|\\s+${JOIN}\\s+)(?:please\\s+)?(?=(?:${CHANGES}|order|get|find|show)\\s|(?<=${JOIN}\\s+)my\\s|(?<=[.!?।]\\s*)(?:what|which|how|can|could|is|are|do|i|i'm|thanks|thank|mujhe|मुझे|నాకు)\\s)[\\s\\S]*$`.normalize('NFC'), 'iu');
const ADDRESS = [
  new RegExp(`(?<![\\p{L}\\p{M}])(?:(?:please )?(?:${CHANGES}) (?:(?:my|the|our|new|home|delivery|saved) )*address (?:to|as|is|:|=)|my new (?:home |delivery )?address (?:is|to|:|=)|my (?:home |delivery )?address (?:to|should be|is now|has changed to))[\\s:]*(\\S[\\s\\S]*)$`, 'iu'),
  new RegExp(`(?<![\\p{L}\\p{M}])(?:${NOUN.address})[\\s:]+(?:(?:ko|को|badal ?kar|बदल ?कर) )*(\\S[\\s\\S]*?)\\s*(?:గా)?\\s+(?:${CHANGED})[\\p{L}\\p{M} ]*[.!।]*\\s*$`.normalize('NFC'), 'iu'),
];
const ENDS = /(?:[\s,.;:!।"”]+|\s+(?:please|pls)|(?<=[\p{Script=Telugu}\u200c])గా)+$/iu;
/** The address keeps its capitals and its commas, so it is read from the message itself. `left`: the message without it. */
function readAddress(message: string): { address: string; left: string } | null {
  for (const words of ADDRESS) {
    const found = words.exec(message.normalize('NFC'));
    if (!found) continue;
    const tail = AFTER_ADDRESS.exec(found[1]!)?.[0] ?? '';
    const address = found[1]!.slice(0, found[1]!.length - tail.length).replace(ENDS, '').trim();
    if (/[\p{L}\p{N}]{2}/u.test(address)) return { address, left: `${message.normalize('NFC').slice(0, found.index)}. ${tail.replace(/^[\s.;,]+/, '')}` };
  }
  return null;
}

type Read = { change: Change; wants: Field | null; strange: boolean };
/** Reads the parts that speak of the profile. `strange`: a food stands there that is none of the change, or one that code does not know. */
function readFields(parts: string[], profile: Profile, orderLimit: boolean): Read {
  const change: Change = {};
  let wants: Field | null = null;
  const all = parts.join(' . ');
  const lasting = FOR_GOOD.test(all);
  const inProfile = regex(PROFILE).test(all);
  const once = ONCE.test(all) && !inProfile;
  const about = (field: Field) => parts.filter((part) => ABOUT[field].test(part));
  const one = <T>(found: T[], now: T | null) => { const others = found.filter((value) => value !== now); return others.length === 1 ? others[0] : !others.length && found.length === 1 ? found[0] : undefined; };

  const cities = about('city');
  if (cities.length || MOVED.test(all) || inProfile) {
    const city = one(citiesIn((cities.length ? cities.join(' ') : all).replace(OLD_VALUE, ' ')), profile.city);
    if (city) change.city = city;
    else if (cities.length) wants = 'city';
  }
  const addresses = about('address');
  if (addresses.length && addresses.every((part) => TAKES_OUT.test(part))) change.address = null;
  else if (addresses.length) wants ??= 'address';
  if (!cities.length && !change.city && TO_A_PLACE.test(all)) wants ??= 'city';
  const diets = once ? [] : about('diet');
  if (diets.length || (!once && lasting && I_AM.test(all))) {
    const text = (diets.length ? diets.join(' ') : all).replace(OLD_VALUE, ' ');
    const diet = one(dietsIn(text), profile.diet);
    if (diet) change.diet = diet;
    else if (diets.length) wants ??= 'diet';
    if (diet === 'veg' && word('vegan').test(text)) change.add = ['dairy', 'egg'];
  }
  const budgets = once || (orderLimit && !lasting) ? [] : about('budget');
  if (budgets.length) {
    const text = budgets.join(' ').replace(OLD_VALUE, ' ');
    const sums = amountsIn(text);
    const sum = one(sums, profile.budget);
    const old = profile.budget;
    const odd = NO_SUM.test(text) || (sum !== undefined && old !== null && ((RAISES.test(text) && sum < old) || (LOWERS.test(text) && sum > old)));
    if (!odd && sum !== undefined && profileInputSchema.shape.budget.safeParse(sum).success) change.budget = sum;
    else if (!sums.length && (TAKES_OUT.test(text) || NONE.test(text))) change.budget = null;
    else wants ??= 'budget';
  }
  const consumed: string[] = [];
  let unread = false;
  if (!once) {
    const lists = parts.filter((part) => ABOUT.foods.test(part) || NO_MORE.test(part) || ONLY_FOODS.test(tagged(part)));
    const isList = lists.some((part) => NO_MORE.test(part) || (ABOUT.foods.test(part) && (foodTags(part).length > 0 || regex(NOUN.foods).test(part))));
    for (const part of isList ? lists : []) {
      const tags = foodTags(part);
      const names = [...tags.map(foodName), ...profile.unlabelled_allergies.filter((food) => part.includes(food))];
      consumed.push(...tags);
      if (NO_MORE.test(part) || TAKES_OUT.test(part)) {
        if (names.length) change.remove = [...(Array.isArray(change.remove) ? change.remove : []), ...names];
        else if (ALL_OUT.test(part)) change.remove = 'all';
        else unread = true;
      } else if (names.length) {
        change.add = [...(change.add ?? []), ...names];
        if (regex(`${START}(?:change|set|update) ${LEAD}(?:${NOUN.foods}) to${END}`).test(part)) change.remove = 'all';
      } else if (regex(`(?:${NOUN.foods})$`).test(part)) wants ??= 'foods';
      else unread = true;
    }
    if (!isList && lasting) {
      const { exclude_allergens = [] } = readBans(all);
      const tags = foodTags(all).filter((tag) => exclude_allergens.includes(foodName(tag)));
      if (tags.length) change.add = [...(change.add ?? []), ...tags.map(foodName)];
      consumed.push(...tags);
    }
  }
  return { change, wants, strange: unread || parts.some((part) => foodTags(part).some((tag) => !consumed.includes(tag))) };
}

/**
 * What a message wants changed in the profile, or null when it does not speak of that. Read by code alone: a value counts only when it stands
 * in the words of the user, with words of saving or changing about his own profile. "I am vegetarian" alone is a rule of this order (D22, D54).
 * `orderLimit`: a limit of this order is open, and then "raise my budget" means that one, unless he names the profile.
 */
export function profileWish(message: string, profile: Profile, orderLimit: boolean): Wish | null {
  const text = plain(message);
  if (ONLY_ASKS.test(text) || NOT_SO.test(text) || (NOT_HIS.test(text) && !HIS_OWN.test(text))) return null;
  const at = readAddress(message);
  // `plain` takes the sign away, and minus five is not five.
  const parts = partsOf(plain((at ? at.left : message).replace(/(?<=^|\s)[-−]\s?(?=₹?\s?\d)/gu, 'minus ')));
  const isOwn = (part: string) => FIELDS.some((field) => ABOUT[field].test(part)) || FOR_GOOD.test(part) || MOVED.test(part) || NO_MORE.test(part);
  const listed = parts.some((part) => ABOUT.foods.test(part));
  // "From now on I am vegetarian and no peanuts": what holds for good holds for each rule beside it.
  const forGood = parts.some((part) => FOR_GOOD.test(part));
  const mine = (part: string) => !isNoWish(part) && (isOwn(part) || (listed && ONLY_FOODS.test(tagged(part))) || (forGood && RULE.test(tagged(part))));
  let own = parts.filter(mine);
  if (!at && !own.length) return null;
  let read = readFields(own, profile, orderLimit);
  const nothing = () => !Object.keys(read.change).length && !read.wants && !at;
  // "I am vegetarian. Save it in my profile.": the value stands before the word that makes it last.
  if (nothing() && own.some((part) => FOR_GOOD.test(part))) read = readFields(own = parts.filter((part) => !isNoWish(part)), profile, orderLimit);
  const others = parts.filter((part) => !own.includes(part)).filter((part) => !NO_WISH.test(part) && !languageWish(part)?.only);
  const rest = others.join('. ');
  if (nothing()) return own.some((part) => FOR_GOOD.test(part) || FIELDS.some((field) => ABOUT[field].test(part))) ? { change: null, wants: null, rest: '' } : null;
  if (read.strange) return { change: null, wants: null, rest: '' };
  if (at && at.address.length <= 200) { read.change.address = at.address; if (read.wants === 'address') read.wants = null; }
  else if (at) read.wants ??= 'address';
  // Every word of the clauses must be known, and what stands beside them must be an order like any other: "just kidding" is none, and "600" behind a sum may correct it.
  const sure = own.every((part) => isKnown(part, profile)) && others.every((part) => isPlainOrder(part) && !/^[\d₹ ]+$/.test(part)) && !/["“”«»]/.test(message) && !asksAbout(text, own) && !(at && HEDGED.test(plain(at.address)));
  return { change: Object.keys(read.change).length ? read.change : null, wants: read.wants, rest, ...(!sure && Object.keys(read.change).length && { unsure: true as const }) };
}

const SMALL = 8;
const LIKE_AN_ADDRESS = /\d|,|(?<!\p{L})(?:flat|house|road|street|nagar|cross|block|colony|floor|sector|lane|apartments?)(?!\p{L})/iu;
/** The answer to "what shall I save?": the value alone. Null for a message about something else. */
export function valueFor(field: Field, message: string, profile: Profile): Change | null {
  const text = plain(message);
  // A question whether a city is served names one and answers nothing.
  const answers = !/[?？]/.test(text) && !isNoWish(text) && isKnown(text, profile);
  const only = <T>(found: T[]) => (answers && found.length === 1 && text.split(' ').length <= SMALL ? found[0] : undefined);
  const food = foodTags(text).length > 0;
  if (field === 'city') { const city = only(citiesIn(text)); return city ? { city } : null; }
  if (field === 'diet') { const diet = only(dietsIn(text)); return diet ? { diet } : null; }
  if (field === 'budget') {
    if (NONE.test(text)) return { budget: null };
    const budget = food ? undefined : only(amountsIn(text));
    return budget !== undefined && profileInputSchema.shape.budget.safeParse(budget).success ? { budget } : null;
  }
  if (field === 'foods') return food && ONLY_FOODS.test(tagged(text)) ? { add: foodTags(text).map(foodName) } : null;
  const address = message.trim().replace(ENDS, '');
  return LIKE_AN_ADDRESS.test(address) && !food && !/[?]/.test(address) && address.length >= 3 && address.length <= 200 && !HEDGED.test(text) && !word('want|order|get me|chahiye|kavali').test(text) && !profileWish(message, profile, false) ? { address } : null;
}

/** What the model hands to its tool. Null as soon as one value does not stand in each text of the user. */
export function provenChange(given: { city?: string; address?: string; diet?: string; add_foods?: string[]; remove_foods?: string[]; budget?: number }, texts: string[]): Change | null {
  const inAll = (test: (text: string) => boolean) => texts.length > 0 && texts.every((text) => test(plain(text)));
  const bare = (text: string) => inDigits(text).replace(/[^\p{L}\p{M}\p{N}]/gu, '');
  const { city, address, diet, budget } = given;
  const [add, remove] = [given.add_foods ?? [], given.remove_foods ?? []];
  const named = (food: string) => inAll((text) => {
    const labels = allergensOf(food.toLowerCase());
    return ` ${text} `.includes(` ${plain(food)} `) || (labels.length > 0 && labels.every((label) => foodsIn(tagged(text)).some((tag) => allergensOf(tag).includes(label))));
  });
  const known = CITIES.find((one) => one === city);
  if ((city !== undefined && !(known && inAll((text) => citiesIn(text).includes(known))))
    || (address !== undefined && !(bare(address).length > 2 && inAll((text) => bare(text).includes(bare(address)))))
    || (diet !== undefined && !inAll((text) => dietsIn(text).some((one) => one === diet)))
    || (budget !== undefined && !inAll((text) => amountsIn(text).includes(budget)))
    || ![...add, ...remove].every(named)) return null;
  const change: Change = { ...(known && { city: known }), ...(address !== undefined && { address }), ...(diet !== undefined && { diet: diet as Diet }), ...(add.length && { add }), ...(remove.length && { remove }), ...(budget !== undefined && { budget }) };
  return Object.keys(change).length ? change : null;
}

/** The profile after the change, as the profile page would send it. The place on the map belongs to the old address, so it goes with it. */
export function changed(profile: Profile, { city = profile.city, address, diet = profile.diet, add = [], remove = [], budget = profile.budget }: Change): ProfileInput {
  const foods = [...profile.allergens, ...profile.unlabelled_allergies];
  const gone = remove === 'all' ? foods : Object.values(parseAllergies(remove)).flat() as string[];
  const text = address !== undefined ? address : city === profile.city ? undefined : null;
  return {
    city, diet, budget, allergens: [...foods.filter((food) => !gone.includes(food)), ...add],
    address: text === undefined ? profile.address : text === null ? null : text === profile.address?.text && city === profile.city ? profile.address : { text, lat: null, lng: null },
  };
}

/** The new profile lets something through that the old one did not: a food, a diet that allows more, or more money without a second question. */
export function isLooser(before: Profile, after: Profile): boolean {
  const { foods, diet } = freedBy(before, after);
  return foods.length > 0 || diet || (before.budget !== null && (after.budget === null || after.budget > before.budget));
}
