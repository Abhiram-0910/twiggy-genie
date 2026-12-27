import {
  type AskedFor, type AskedRequest, type Delivery, type Dish, type Line, type Profile, type Receipt, type ReceiptCheck, type Refusal,
  type RefusalCode, type RestaurantCard, refuse,
} from '@/contract';
import { STATUS_SECONDS } from '@/contract/policy';
import type { CartLine } from './bill';
import { cheaperNote, cheaperOf } from './cheaper';
import { secondQuestion } from './confirm';
import { checkDish } from './guard';

export type ReceiptInput = {
  /** The profile with the rules of this order already on top. */
  profile: Profile;
  asked_for?: AskedFor | null;
  restaurant: RestaurantCard;
  lines: CartLine[];
  /** All dishes of the restaurant, to say honestly what else its kitchen cooks. */
  kitchen: Dish[];
  delivery: Delivery;
  max_total?: number | null;
  max_eta_minutes?: number | null;
};

/** The label of a friend stands in the name, because the published schemas of the tools have no field for a person. */
export function toLine(dish: Dish, quantity: number, label?: string, requests?: AskedRequest[] | null): Line {
  return {
    dish_id: dish.id, name: label ? `${dish.name} (${label})` : dish.name, quantity, unit_price: dish.price, line_total: dish.price * quantity,
    veg_type: dish.veg_type, jain_friendly: dish.jain_friendly, spice_level: dish.spice_level,
    allergens: dish.allergens, prep_minutes: dish.prep_minutes, ...(requests?.length && { kitchen_requests: requests }),
  };
}

/** Every sentence here is made from data by code. No model writes any part of a receipt. */
export function buildReceipt(input: ReceiptInput): Receipt {
  const { profile, restaurant, delivery } = input;
  const items = input.lines.map(({ dish, quantity, friend, requests }) => toLine(dish, quantity, friend?.label, requests));
  const total = items.reduce((sum, item) => sum + item.line_total, 0);
  return {
    restaurant, items, total, delivery,
    ...(input.asked_for && { asked_for: input.asked_for }),
    checks: [
      dietCheck(input), allergenCheck(input),
      {
        rule: 'open', passed: restaurant.is_open,
        says: restaurant.is_open ? `${restaurant.name} takes orders now.` : `${restaurant.name} is closed and takes no orders.`,
        based_on: `is_open is ${restaurant.is_open}; listed hours ${restaurant.open_hours}`,
      },
      limitCheck('total', total, input.max_total, 'rupees', items.map((i) => `${i.dish_id}: ${i.quantity} x ${i.unit_price}`).join('; ')),
      limitCheck('eta', delivery.eta_minutes, input.max_eta_minutes, 'minutes',
        `longest preparation ${delivery.prep_minutes} + travel ${delivery.travel_minutes} for ${delivery.distance_km} km in a straight line`),
    ],
    not_known: notKnown(input),
    second_question: secondQuestion(total, profile.budget),
  };
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
/** The foods stand first here too, for the same reason. */
const alsoCooks = (foods: string[]) => `${capital(foods.join(', ').replaceAll('_', ' '))}: this kitchen also cooks with ${foods.length > 1 ? 'them' : 'it'}`;

const NOT_LABELLED = ': not labelled. The data does not say which dishes contain it. Ask the restaurant before you order.';
/** Every food the data does not label gets this sentence, never the word safe. The food stands first, so that no small screen cuts it off. */
export const notLabelled = (food: string) => capital(food) + NOT_LABELLED;
/** The food of such a sentence. Undefined for every other note. */
export const unlabelledFood = (note: string) => (note.endsWith(NOT_LABELLED) ? note.slice(0, -NOT_LABELLED.length) : undefined);

/** Every line is judged by the rules of the person who eats it. Without friends that is always the user. */
const verdictOf = (profile: Profile, { dish, friend }: CartLine) => checkDish(friend ?? profile, dish);
const idOf = ({ dish, friend }: CartLine) => (friend ? `${dish.id} (${friend.label})` : dish.id);

/** "Host veg, Friend 1 jain": everybody who has a dish in a group order. Undefined when there is only the user. */
function perPerson({ profile, lines }: ReceiptInput, tell: (rules: Pick<Profile, 'diet' | 'allergens'>) => string): string | undefined {
  if (!lines.some((line) => line.friend)) return undefined;
  return [...new Set(lines.map(({ friend }) => `${friend?.label ?? 'Host'} ${tell(friend ?? profile)}`))].join(', ');
}

function dietCheck(input: ReceiptInput): ReceiptCheck {
  const { profile, lines, asked_for } = input;
  const bad = lines.filter((line) => !verdictOf(profile, line).diet_ok).map(({ dish, friend }) => toLine(dish, 1, friend?.label).name);
  const source = asked_for?.diet === profile.diet ? ' Asked for in this order.' : '';
  const people = perPerson(input, ({ diet }) => diet);
  const whose = people ? `the diet of the person who eats it (${people})` : `a ${profile.diet} diet`;
  return {
    rule: 'diet', passed: bad.length === 0,
    says: (bad.length ? `Does not fit ${whose}: ${bad.join(', ')}.` : `Every dish fits ${whose}.`) + source,
    based_on: lines.map((line) => `${idOf(line)}: ${line.dish.veg_type}${line.dish.jain_friendly ? ', Jain-friendly' : ''}`).join('; '),
  };
}

function allergenCheck(input: ReceiptInput): ReceiptCheck {
  const { profile, lines, asked_for } = input;
  const bad = lines.filter((line) => verdictOf(profile, line).allergens_hit.length > 0).map(({ dish, friend }) => toLine(dish, 1, friend?.label).name);
  const avoided = profile.allergens.join(', ');
  const people = perPerson(input, ({ allergens }) => `avoids ${allergens.join(' and ') || 'nothing that the data labels'}`);
  const source = asked_for?.allergens.length ? ` Asked for in this order: no ${asked_for.allergens.join(', ')}.` : '';
  const fine = people ? `No dish lists what the person who eats it avoids (${people}).`
    : avoided ? `No dish lists ${avoided}.` : `No allergen to check: you named none${profile.unlabelled_allergies.length ? ' that the data labels' : ''}.`;
  return {
    rule: 'allergens', passed: bad.length === 0,
    says: (bad.length ? `Contains what ${people ? 'the person who eats it' : 'you'} must avoid (${people ?? avoided}): ${bad.join(', ')}.` : fine) + source,
    based_on: lines.map((line) => `${idOf(line)}: ${line.dish.allergens.join(', ') || 'none listed'}`).join('; '),
  };
}

function limitCheck(
  rule: 'total' | 'eta', value: number, limit: number | null | undefined, unit: string, based_on: string,
): ReceiptCheck {
  const passed = limit == null || value <= limit;
  const says = `${rule === 'total' ? 'Total' : 'Arrives in about'} ${value} ${unit}`;
  if (limit == null) return { rule, passed, says: `${says}.`, based_on };
  return { rule, passed, says: `${says}, ${passed ? 'within' : 'above'} your limit of ${limit}.`, based_on };
}

/** A wish is no promise, so it stands among what is not known yet. */
export const askedNote = (dish: string, wishes: string[]) => `${wishes.join(', ')} (${dish}): asked. The kitchen answers before it cooks.`;

/** The number is the one of the order clock. */
export const CANCEL_NOTE = `You can cancel at no cost until the kitchen starts to cook, about ${STATUS_SECONDS.preparing} seconds after your yes.`;

function notKnown({ profile, kitchen, delivery, lines }: ReceiptInput): string[] {
  const notes = profile.unlabelled_allergies.map(notLabelled);
  const inKitchen = profile.allergens.filter((allergen) => kitchen.some((dish) => dish.allergens.includes(allergen)));
  if (inKitchen.length) notes.push(`${alsoCooks(inKitchen)}. The data says nothing about traces.`);
  notes.push(...lines.flatMap(({ dish, friend, requests }) => (requests?.length ? [askedNote(toLine(dish, 1, friend?.label).name, requests.map(({ text }) => text))] : [])));
  notes.push(...groupNotes(profile, lines, kitchen));
  // The host can swap his own dishes only.
  for (const { dish, quantity, friend } of lines) {
    const cheaper = friend ? undefined : cheaperOf(dish, kitchen, profile);
    if (cheaper) notes.push(cheaperNote(cheaper, quantity));
  }
  if (delivery.measured_to === 'city_middle') notes.push('Your address has no map point, so the arrival time is measured to the middle of the city.');
  notes.push('The data has no delivery fee, tax or discount. The total is the sum of the dishes.', CANCEL_NOTE);
  return notes;
}

/** What the people of a group order must know about each other. Free words of a friend are not repeated here: a model reads this. */
function groupNotes(profile: Profile, lines: CartLine[], kitchen: Dish[]): string[] {
  const friends = [...new Map(lines.flatMap(({ friend }) => (friend ? [[friend.number, friend] as const] : []))).values()];
  if (!friends.length) return [];
  const notes: string[] = [];
  for (const { label, allergens, named_unlabelled } of friends) {
    if (named_unlabelled) notes.push(`${label} named something to avoid that the data does not label. Ask ${label} before you order.`);
    const inKitchen = allergens.filter((allergen) => kitchen.some((dish) => dish.allergens.includes(allergen)));
    if (inKitchen.length) notes.push(`${alsoCooks(inKitchen)}. ${label} avoids ${inKitchen.length > 1 ? 'them' : 'it'}. The data says nothing about traces.`);
  }
  for (const { label, number, allergens } of [{ label: 'Host', number: 0, allergens: profile.allergens }, ...friends]) {
    if (!lines.some(({ friend }) => (friend?.number ?? 0) === number)) continue;
    const near = lines.filter(({ dish, friend }) => (friend?.number ?? 0) !== number && dish.allergens.some((allergen) => allergens.includes(allergen)));
    if (near.length) {
      const names = near.map(({ dish, friend }) => toLine(dish, 1, friend?.label ?? 'Host').name);
      notes.push(`${names.join(', ')} lists what ${label} avoids. All dishes come in one delivery, so keep them apart.`);
    }
  }
  return notes;
}

const CODE_OF_RULE: Record<ReceiptCheck['rule'], RefusalCode> = {
  allergens: 'ALLERGEN_CONFLICT', diet: 'DIET_CONFLICT', open: 'RESTAURANT_CLOSED', total: 'OVER_LIMIT', eta: 'TOO_SLOW',
};

/** The refusal for a receipt that may not be ordered, the most serious rule first. Undefined when all is fine. */
export function refusalOf(receipt: Receipt, city: Profile['city']): { ok: false; refusal: Refusal } | undefined {
  if (receipt.restaurant.city !== city) {
    return refuse('OUT_OF_AREA', `${receipt.restaurant.name} is in ${receipt.restaurant.city}, your profile says ${city}. Empty the cart or change the city back.`);
  }
  const failed = Object.keys(CODE_OF_RULE)
    .map((rule) => receipt.checks.find((check) => check.rule === rule && !check.passed))
    .find((check) => check !== undefined);
  return failed && refuse(CODE_OF_RULE[failed.rule], failed.says);
}
