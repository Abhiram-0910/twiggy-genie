import type { AskInput, Diet } from '@/contract';

/** Everyday names of foods, and the English word that parseAllergies in domain/guard.ts sorts further. */
const FOODS: Record<string, string> = {
  tree_nuts: 'tree ?nuts?',
  peanuts: 'peanuts?|ground ?nuts?|(?:moo?ng|mung) ?(?:ph|f)al+i|singdana|palli(?:lu)?|verusanaga(?:lu)?|मू[ंँ]गफली|పల్లీలు|పల్లి|వేరుశ[నె]*గ',
  nuts: 'nuts?|नट्स|నట్స్',
  cashew: 'cashews?|cashew ?nuts?|kaju|काजू|జీడిపప్పు', almond: 'almonds?|badam|बादाम|బాదం', walnut: 'walnuts?|akhrot|अखरोट', pistachio: 'pistachios?|pista|पिस्ता',
  dairy: 'dairy|lactose|curd|yogh?urt|dahi|cream|perugu|दही|పెరుగు', milk: 'milk|doodh|dudh|paalu|दूध|పాలు',
  cheese: 'cheese|चीज़?', paneer: 'paneer|panner|पनीर|పనీర్', butter: 'butter|makhan|मक्खन|వెన్న', ghee: 'ghee|neyyi|घी|నెయ్యి',
  egg: 'eggs?|and[ae]|guddu|gudlu|अंडा|अंडे|गुड्डू|గుడ్డు|గుడ్లు', gluten: 'gluten|ग्लूटेन|గ్లూటెన్', wheat: 'wheat|gehun?|maida|godhumalu|गेहूं|मैदा|గోధుమ',
  soy: 'soya?|soya ?beans?|tofu|सोया|సోయా',
  shellfish: 'shell ?fish|prawns?|shrimps?|crabs?|lobsters?|jhinga|royyalu|झींगा|రొయ్యలు',
  fish: 'fish|machh?l?i|chepalu|मछली|చేప(?:లు)?', sesame: 'sesame|nuvvulu|तिल|నువ్వులు', mustard: 'mustard|sarson|सरसों|ఆవాలు',
  onion: 'onions?|pyaa?j?z?|ullipaya(?:lu)?|प्याज़?|ఉల్లిపాయ(?:లు)?', garlic: 'garlic|la[hs]+un|lehsun|vellulli|लहसुन|వెల్లుల్లి', mushroom: 'mushrooms?|मशरूम|పుట్టగొడుగులు',
  coconut: 'coconut|nariyal|kobbari|नारियल|కొబ్బరి', chicken: 'chicken|murgh?|चिकन|చికెన్', mutton: 'mutton|मटन|మటన్', beef: 'beef', pork: 'pork',
  meat: 'meat|gosht|maa?ns|mamsam|मांस|మాంసం', nonveg: 'non[ -]?veg(?:etarian)?|नॉन ?वेज|నాన్ ?వెజ్',
};
const START = '(?<![\\p{L}\\p{M}\\p{N}])';
const END = '(?![\\p{L}\\p{M}\\p{N}])';
const word = (alternatives: string) => new RegExp(`${START}(?:${alternatives})${END}`, 'giu');
const ALIASES = Object.entries(FOODS).map(([food, names]) => [food, word(names)] as const);

const BEFORE = "(?:no|without|avoid|exclud(?:e|ing)|(?:do not|don't|dont|can't|cant|cannot|can not|never|won't) (?:want|eat|have|like|add|put|take|include)|bina|बिना)";
const ALLERGIC = "(?<!not |n't |no longer )(?:allergic|intolerant) (?:to|of)|(?<!no |not an |any )(?:allergy|intolerance) (?:to|of|from)";
const NOT_AFTER = "(?:ke bina|के बिना|(?:nahi+n?|nai|नहीं|नही|mat|मत)(?! (?:hai|h|hain|mila|aaya|है|हैं|मिला))|vadd?h?u|voddu|వద్దు|lekunda|లేకుండా|[- ]?free)";
const ALLERGY_AFTER = '(?:(?:se |ki |की |से )?(?:allergy|allergies|allergic|intolerant|intolerance|एलर्जी|అలర్జీ|ఎలర్జీ))';
/** After a soft food these make a dish: "no butter chicken" is not a ban on all dairy. A nut stays banned in every dish. */
const DISH = 'masala|curry|rice|fried|biryani|bhaji|pav|puri|dosa|tikka|roll|fry|noodles|makhani|paratha|naan|kulcha|sandwich|burger|pizza|shake|salad|soup|bowl|chilli|65';
const ALWAYS = new Set(['peanuts', 'nuts', 'tree_nuts', 'shellfish', 'gluten']);
const OR = '(?:or|nor|and no|ya|या|లేదా|leda)';
const AND = '(?:and|aur|और|mariyu|మరియు|&|,|/)';

/** Foods named after "no", "without", "allergic to". Later ones after a comma or "and" may start a new wish: "no peanuts, paneer please". */
function listAfter(text: string, start: string, isAllergy: boolean): string[] {
  const found: string[] = [];
  const first = new RegExp(`${START}(?:${start}) (?:(?:any|the|added|extra|all|my) )?@(\\w+)`, 'gu');
  for (const match of text.matchAll(first)) {
    let food = match[1]!;
    let rest = text.slice(match.index + match[0].length);
    // "no peanut allergy" says there is none.
    if (!isAllergy && new RegExp(`^ ?${ALLERGY_AFTER}`, 'u').test(rest)) continue;
    for (;;) {
      if (isAllergy || ALWAYS.has(food) || !new RegExp(`^ (?:@\\w+ )?(?:${DISH})${END}|^ @`, 'u').test(rest)) found.push(food);
      const next = rest.match(new RegExp(`^ ?(${OR}|${AND}) ?(?:no )?@(\\w+)`, 'u'));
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
function listBefore(text: string): string[] {
  const list = `((?:@\\w+ ?(?:${AND}|${OR}) ?)*@\\w+)`;
  const found: string[] = [];
  for (const [whole, tail, commas] of [[list, `${ALLERGY_AFTER}${END}`, true], [list, `${NOT_AFTER}${END}`, false]] as const) {
    for (const match of text.matchAll(new RegExp(`(?<!${START}no )${whole}(?: (?:wala|wale|wali|bhi|ko))? ?${tail}`, 'gu'))) {
      // "paneer, peanut nahi": only the last one is refused.
      const refused = commas || / ?free$/.test(match[0]) ? match[1]! : match[1]!.split(',').at(-1)!;
      found.push(...[...refused.matchAll(/@(\w+)/g)].map((hit) => hit[1]!));
    }
  }
  return found;
}

const SELF = "(?:i am|i'm|im|we are|we're|main|mein|hum|nenu|memu|मैं|हम|నేను|మేము)(?: (?:a|an|pure|strict|strictly|also|only))*";
const VEG = '(?:veg|vegetarian|shakahari|shaakahari|शाकाहारी|वेज|శాఖాహారి|శాకాహారి|వెజ్)';
const MEAL = '(?:food|meal|dinner|lunch|breakfast|snack|khana|only|hoon|hun|hu|hain|हूँ|हूं|खाना)';
/** Statements about the person or the whole meal. "veg biryani" is only the name of a dish. */
const IS_VEG = new RegExp(`${START}(?:${SELF} ${VEG}|(?:pure|only|strictly|strict|something) ${VEG}|${VEG} ${MEAL})${END}|(?:^|[,.;!] ?)${VEG} ?(?:$|[,.;!])`, 'u');
/** "kuch teekha veg chahiye", "veg under 300": nothing follows that could make it the name of a dish. */
const WANTED = '(?:chahiye|chahie|chaiye|kavali|kaavali|please|(?:under|below|within) ?(?:₹|rs\\.? ?)?\\d+|\\d+ ke andar|चाहिए|కావాలి)';
const VEG_WANTED = new RegExp(`${START}${VEG} ${WANTED}${END}`, 'u');
const MEAT = ['nonveg', 'chicken', 'mutton', 'meat', 'fish', 'shellfish', 'beef', 'pork'];
const IS_VEGAN = new RegExp(`${START}(?:${SELF} vegan|vegan ${MEAL}|only vegan)${END}|(?:^|[,.;!] ?)vegan ?(?:$|[,.;!])`, 'u');

/** Clear food rules in one message. A dish name that contains a food ("peanut chutney dosa") is a wish and no rule. */
export function readBans(message: string): AskInput {
  let text = message.normalize('NFC').toLowerCase().replace(/[’`]/g, "'").replace(/\s+/g, ' ').trim();
  for (const [food, names] of ALIASES) text = text.replace(names, `@${food}`);
  text = text.replace(/@tree_@nuts/g, '@tree_nuts').replace(/ ?- ?(?=free)/g, ' ');
  const found = new Set([...listAfter(text, BEFORE, false), ...listAfter(text, ALLERGIC, true), ...listBefore(text)]);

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
