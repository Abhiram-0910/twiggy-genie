import { ALLERGENS, type Allergen, type AskedFor, type AskInput, type Diet, type Dish, type Profile, refuse, type Rules } from '@/contract';

/** Everyday words for the allergens the data labels. "nuts" is unclear, so it blocks both kinds. */
const ALLERGY_WORDS: Record<string, Allergen[]> = {
  milk: ['dairy'], lactose: ['dairy'], cheese: ['dairy'], paneer: ['dairy'], ghee: ['dairy'], butter: ['dairy'],
  wheat: ['gluten'], celiac: ['gluten'], coeliac: ['gluten'], maida: ['gluten'],
  soya: ['soy'], soybean: ['soy'], tofu: ['soy'],
  groundnut: ['peanut'],
  nut: ['peanut', 'tree_nut'], cashew: ['tree_nut'], almond: ['tree_nut'], walnut: ['tree_nut'], pistachio: ['tree_nut'],
  prawn: ['shellfish'], shrimp: ['shellfish'], crab: ['shellfish'], lobster: ['shellfish'],
};

function lookUp(word: string): Allergen[] {
  const single = word.replace(/s$/, '');
  const labelled = ALLERGENS.find((a) => a === word || a === single);
  return labelled ? [labelled] : (ALLERGY_WORDS[word] ?? ALLERGY_WORDS[single] ?? []);
}

/** Sorts free words into allergens the data labels and allergies it knows nothing about. */
export function parseAllergies(words: string[]): Pick<Profile, 'allergens' | 'unlabelled_allergies'> {
  const known = new Set<Allergen>();
  const unlabelled = new Set<string>();
  // One entry can name several foods: "peanut and sesame". Each is looked up alone, so none hides behind another.
  for (const word of words.flatMap((entry) => entry.split(/[,;/&+]|\b(?:and|or)\b/i))) {
    const text = word.trim().toLowerCase();
    if (!text || text === 'none') continue;
    const parts = text.split(/[^a-z]+/);
    const whole = lookUp(parts.join('_'));
    // "peanut butter" is no label, but one of its words is
    const hits = whole.length ? whole : parts.flatMap(lookUp);
    if (hits.length) hits.forEach((a) => known.add(a));
    else unlabelled.add(text);
  }
  return { allergens: [...known], unlabelled_allergies: [...unlabelled] };
}

/** From loose to strict. Each diet allows only dishes that the one before it allows too. */
const STRICTNESS: Diet[] = ['nonveg', 'eggetarian', 'veg', 'jain'];
export const stricter = (a: Diet, b: Diet): Diet => (STRICTNESS.indexOf(a) >= STRICTNESS.indexOf(b) ? a : b);
const union = <T>(a: T[], b: T[]): T[] => [...new Set([...a, ...b])];

/** What a call asks for, sorted. Null when it asks for nothing; "nonveg" forbids nothing, so it is no rule. */
export function readAsk({ diet, exclude_allergens }: AskInput): AskedFor | null {
  const asked = { diet: diet && diet !== 'nonveg' ? diet : null, ...parseAllergies(exclude_allergens ?? []) };
  return asked.diet || asked.allergens.length || asked.unlabelled_allergies.length ? asked : null;
}

export type Freed = { foods: string[]; diet: boolean };
/** What the new profile lets through and the old one did not. */
export function freedBy(before: Profile, after: Profile): Freed {
  const kept: string[] = [...after.allergens, ...after.unlabelled_allergies];
  return { foods: [...before.allergens, ...before.unlabelled_allergies].filter((food) => !kept.includes(food)), diet: stricter(before.diet, after.diet) !== after.diet };
}
/** The rules of an order without what he has just taken out of his profile. */
export function withoutFreed(asked: AskedFor | null, { foods, diet }: Freed): AskedFor | null {
  if (!asked) return null;
  const left = { diet: diet ? null : asked.diet, allergens: asked.allergens.filter((food) => !foods.includes(food)), unlabelled_allergies: asked.unlabelled_allergies.filter((food) => !foods.includes(food)) };
  return left.diet || left.allergens.length || left.unlabelled_allergies.length ? left : null;
}

/** Rules only pile up. Nothing a later call says can take one away. */
export function mergeAsked(a: AskedFor | null, b: AskedFor | null): AskedFor | null {
  if (!a || !b) return a ?? b;
  return {
    diet: a.diet && b.diet ? stricter(a.diet, b.diet) : (a.diet ?? b.diet),
    allergens: union(a.allergens, b.allergens),
    unlabelled_allergies: union(a.unlabelled_allergies, b.unlabelled_allergies),
  };
}

/**
 * The limits of the order in the cart, named in the chat. `max_total` with `portions` was meant for so many dishes and ends when
 * there are more. `max_price` is for each dish, "under 200 per portion", and holds for any number of them. `below`: amounts that were said
 * as "under" or "less than", so that exactly this much is too much already. In the tools a limit includes its own amount.
 * `max_eta_minutes`: the longest time until the food arrives, however many dishes there are.
 */
export type Cap = { max_total?: number; portions?: number; max_price?: number; below?: number[]; max_eta_minutes?: number };
/** Common allergies that the data has no label for. No dish can be refused for them, so the bill waits for the answer and then names them. */
const UNLABELLED = ['sesame', 'mustard', 'fish'] as const;
export type AskedFood = Allergen | (typeof UNLABELLED)[number];
export const isUnlabelled = (food: string): food is (typeof UNLABELLED)[number] => (UNLABELLED as readonly string[]).includes(food);
/** What Genie has asked about and the user has not answered yet: foods to leave out, and amounts that may be the most for the order. */
export type Open = { allergens: AskedFood[]; sums: number[] };
/** What the row of the cart keeps. The cap stands apart from the rules about food, because the published field asked_for has no place for it. */
export type StoredRules = AskedFor & { cap?: Cap; open?: Open };

export function splitRules(stored: StoredRules | null): { asked: AskedFor | null; cap: Cap | null; open: Open | null } {
  if (!stored) return { asked: null, cap: null, open: null };
  const { cap = null, open = null, ...food } = stored;
  return { asked: food.diet || food.allergens.length || food.unlabelled_allergies.length ? food : null, cap, open };
}
export const joinRules = (asked: AskedFor | null, cap: Cap | null, open: Open | null): StoredRules | null => (
  cap || open ? { ...(asked ?? { diet: null, allergens: [], unlabelled_allergies: [] }), ...(cap && { cap }), ...(open && { open }) } : asked
);
/** An allergen that Genie has asked about is refused like one that was named, until the answer. */
export const withOpen = (asked: AskedFor | null, open: Open | null): AskedFor | null => (
  open?.allergens.length ? mergeAsked(asked, { diet: null, ...parseAllergies(open.allergens) }) : asked
);
export const ANSWER_FIRST = ' Genie has asked you about this in the chat. Answer there first.';
/** While it is not known if a food without a label makes somebody ill or if an amount is the most for the order, no bill can be right. */
export const refuseUnanswered = (open: Open | null) => {
  const foods = open?.allergens.filter(isUnlabelled) ?? [];
  return foods.length ? refuse('ALLERGEN_CONFLICT', `You named ${foods.join(' and ')}, which the data does not label, and it is not clear yet if you must avoid it.${ANSWER_FIRST}`) : refuseUnknownSum(open);
};
const refuseUnknownSum = (open: Open | null) => (
  open?.sums.length ? refuse('OVER_LIMIT', `You named ${open.sums.join(' and ')} rupees, and it is not clear yet if that is the most for the whole order.${ANSWER_FIRST}`) : undefined
);
/** Refuses a dish that costs more than the user wants to pay for one. */
export const refuseDear = (max_price: number | undefined, dishes: Pick<Dish, 'id' | 'name' | 'price'>[], hint = '', below: number[] = []) => {
  const dear = max_price === undefined ? undefined : dishes.find(({ price }) => price > max_price || (price === max_price && below.includes(price)));
  return dear && refuse('OVER_LIMIT', `${dear.name} costs ${dear.price} rupees, ${dear.price === max_price ? 'and you said under' : 'above your limit of'} ${max_price} for one dish.${hint}`, { dish_ids: [dear.id] });
};
/** "Under 272" does not reach 272. Only for the total that is exactly the limit: above it the bill is refused anyway. */
export const refuseAtLimit = (total: number, limit: number | undefined, below: number[] = [], hint = '') => (
  total === limit && below.includes(total) ? refuse('OVER_LIMIT', `The total is ${total} rupees, and you said under ${total}.${hint}`) : undefined
);
/** The cap with another limit on the time. Undefined leaves the one that is there, null takes it away. */
export function withEta(cap: Cap | null, minutes: number | null | undefined): Cap | null {
  if (minutes === undefined) return cap;
  const next: Cap = { ...cap, max_eta_minutes: minutes ?? undefined };
  if (minutes === null) delete next.max_eta_minutes;
  return Object.keys(next).length ? next : null;
}
export const capFor = (cap: Cap | null, dishes: number): number | undefined => (
  cap && (cap.portions === undefined || dishes <= cap.portions) ? cap.max_total : undefined
);

/** The profile with the rules of this order on top: never looser than the profile itself. */
export function addRules(profile: Profile, asked: AskedFor | null): Profile {
  if (!asked) return profile;
  return {
    ...profile,
    diet: asked.diet ? stricter(profile.diet, asked.diet) : profile.diet,
    allergens: union(profile.allergens, asked.allergens),
    unlabelled_allergies: union(profile.unlabelled_allergies, asked.unlabelled_allergies),
  };
}

/** The rules that hold for this order, as the page shows them. Fields are named one by one, so the address stays out. */
export function rulesInForce(profile: Profile, asked_for: AskedFor | null): Rules {
  const { city, diet, allergens, unlabelled_allergies, budget } = addRules(profile, asked_for);
  return { city, diet, allergens, unlabelled_allergies, budget, asked_for };
}

const DIET_RULES: Record<Diet, (dish: Dish) => boolean> = {
  veg: (dish) => dish.veg_type === 'veg',
  eggetarian: (dish) => dish.veg_type !== 'nonveg',
  jain: (dish) => dish.veg_type === 'veg' && dish.jain_friendly,
  nonveg: () => true,
};

export type DishVerdict = { allowed: boolean; diet_ok: boolean; allergens_hit: Allergen[]; why: string };

/** The one place that decides if a user may have a dish. Search, menu, cart, preview and order all call it. */
export function checkDish(profile: Pick<Profile, 'diet' | 'allergens'>, dish: Dish): DishVerdict {
  const diet_ok = DIET_RULES[profile.diet](dish);
  const allergens_hit = dish.allergens.filter((a) => profile.allergens.includes(a));
  const reasons: string[] = [];
  if (!diet_ok) {
    const label = dish.veg_type === 'veg' ? 'veg but not Jain-friendly' : dish.veg_type;
    reasons.push(`it is ${label}, the diet is ${profile.diet}`);
  }
  if (allergens_hit.length) reasons.push(`it contains ${allergens_hit.join(', ')}`);
  const allowed = reasons.length === 0;
  return { allowed, diet_ok, allergens_hit, why: allowed ? 'Fits your diet and allergens' : `Not for you: ${reasons.join('; ')}` };
}
