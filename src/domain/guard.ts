import { ALLERGENS, type Allergen, type Diet, type Dish, type Profile } from '@/contract';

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
  for (const word of words) {
    const text = word.trim().toLowerCase();
    if (!text) continue;
    const parts = text.split(/[^a-z]+/);
    const whole = lookUp(parts.join('_'));
    // "peanut butter" is no label, but one of its words is
    const hits = whole.length ? whole : parts.flatMap(lookUp);
    if (hits.length) hits.forEach((a) => known.add(a));
    else unlabelled.add(text);
  }
  return { allergens: [...known], unlabelled_allergies: [...unlabelled] };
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
    reasons.push(`it is ${label}, your diet is ${profile.diet}`);
  }
  if (allergens_hit.length) reasons.push(`it contains ${allergens_hit.join(', ')}`);
  const allowed = reasons.length === 0;
  return { allowed, diet_ok, allergens_hit, why: allowed ? 'Fits your diet and allergens' : `Not for you: ${reasons.join('; ')}` };
}
