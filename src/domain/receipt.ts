import {
  type AskedFor, type Delivery, type Dish, type Line, type Profile, type Receipt, type ReceiptCheck, type Refusal,
  type RefusalCode, type RestaurantCard, refuse,
} from '@/contract';
import { secondQuestion } from './confirm';
import { checkDish } from './guard';

export type ReceiptInput = {
  /** The profile with the rules of this order already on top. */
  profile: Profile;
  asked_for?: AskedFor | null;
  restaurant: RestaurantCard;
  lines: { dish: Dish; quantity: number }[];
  /** All dishes of the restaurant, to say honestly what else its kitchen cooks. */
  kitchen: Dish[];
  delivery: Delivery;
  max_total?: number | null;
  max_eta_minutes?: number | null;
};

export function toLine(dish: Dish, quantity: number): Line {
  return {
    dish_id: dish.id, name: dish.name, quantity, unit_price: dish.price, line_total: dish.price * quantity,
    veg_type: dish.veg_type, jain_friendly: dish.jain_friendly, spice_level: dish.spice_level,
    allergens: dish.allergens, prep_minutes: dish.prep_minutes,
  };
}

/** Every sentence here is made from data by code. No model writes any part of a receipt. */
export function buildReceipt(input: ReceiptInput): Receipt {
  const { profile, restaurant, delivery } = input;
  const items = input.lines.map(({ dish, quantity }) => toLine(dish, quantity));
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

/** Every food the data does not label gets this sentence, never the word safe. */
export const notLabelled = (food: string) => (
  `Not labelled: the data does not say which dishes contain ${food}. Ask the restaurant before you order.`
);

function dietCheck({ profile, lines, asked_for }: ReceiptInput): ReceiptCheck {
  const bad = lines.filter(({ dish }) => !checkDish(profile, dish).diet_ok);
  const source = asked_for?.diet === profile.diet ? ' Asked for in this order.' : '';
  return {
    rule: 'diet', passed: bad.length === 0,
    says: bad.length ? `Does not fit a ${profile.diet} diet: ${bad.map(({ dish }) => dish.name).join(', ')}.${source}` : `Every dish fits a ${profile.diet} diet.${source}`,
    based_on: lines.map(({ dish }) => `${dish.id}: ${dish.veg_type}${dish.jain_friendly ? ', Jain-friendly' : ''}`).join('; '),
  };
}

function allergenCheck({ profile, lines, asked_for }: ReceiptInput): ReceiptCheck {
  const bad = lines.filter(({ dish }) => checkDish(profile, dish).allergens_hit.length > 0);
  const avoided = profile.allergens.join(', ');
  const source = asked_for?.allergens.length ? ` Asked for in this order: no ${asked_for.allergens.join(', ')}.` : '';
  const fine = avoided ? `No dish lists ${avoided}.` : 'No allergen that the data labels was named.';
  return {
    rule: 'allergens', passed: bad.length === 0,
    says: bad.length ? `Contains what you must avoid (${avoided}): ${bad.map(({ dish }) => dish.name).join(', ')}.${source}` : fine + source,
    based_on: lines.map(({ dish }) => `${dish.id}: ${dish.allergens.join(', ') || 'none listed'}`).join('; '),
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

function notKnown({ profile, kitchen, delivery }: ReceiptInput): string[] {
  const notes = profile.unlabelled_allergies.map(notLabelled);
  const inKitchen = profile.allergens.filter((allergen) => kitchen.some((dish) => dish.allergens.includes(allergen)));
  if (inKitchen.length) notes.push(`The same kitchen also cooks dishes with ${inKitchen.join(', ')}. The data says nothing about traces.`);
  if (delivery.measured_to === 'city_middle') notes.push('Your address has no map point, so the arrival time is measured to the middle of the city.');
  notes.push('The data has no delivery fee, tax or discount. The total is the sum of the dishes.');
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
