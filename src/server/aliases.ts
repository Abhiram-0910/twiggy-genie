import { type ToolName, TOOLS } from '@/contract';
import { parseAllergies } from '@/domain/guard';

/**
 * Other names clients use for our arguments, compared without case and underscores. The published schemas stay clean;
 * this runs before the SDK checks them. A name moves only to an argument that the called tool has.
 */
const OTHER_NAMES: Record<string, string[]> = {
  restaurant_id: [],
  dish_id: ['item_id'],
  quantity: ['qty'],
  confirmation_id: [],
  order_id: [],
  max_total: ['budget', 'max_budget', 'budget_limit', 'max_price', 'price_limit', 'price_max', 'max_amount', 'max_cost',
    'max_spend', 'spending_limit', 'total_limit', 'total_max', 'max_total_price', 'max_order_total', 'max_order_value'],
  max_price: ['budget', 'max_budget', 'budget_limit', 'max_total', 'price_limit', 'price_max', 'max_amount', 'max_cost'],
  max_eta_minutes: ['eta', 'max_eta', 'eta_minutes', 'eta_limit', 'max_time', 'max_minutes', 'max_time_minutes', 'time_limit',
    'time_limit_minutes', 'delivery_time', 'delivery_time_minutes', 'max_delivery_time', 'max_delivery_minutes',
    'max_delivery_time_minutes', 'max_delivery_eta', 'max_wait_minutes', 'within_minutes'],
  exclude_allergens: ['allergens', 'allergies', 'allergen', 'allergy', 'avoid', 'avoid_allergens', 'exclude', 'without',
    'excluded_allergens', 'exclude_allergies'],
  diet: ['diet_type', 'dietary', 'dietary_preference', 'dietary_preferences', 'diet_preference'],
  veg_only: ['veg', 'is_veg', 'only_veg', 'vegetarian', 'vegetarian_only'],
};
/** What a bare "id" means depends on the tool. */
const ID_OF_TOOL: Partial<Record<string, string>> = {
  get_menu: 'restaurant_id', add_to_cart: 'dish_id', update_cart_item: 'dish_id',
  place_order: 'confirmation_id', track_order: 'order_id', cancel_order: 'order_id',
};
const CITY_NAMES: Record<string, string> = {
  bengaluru: 'Bengaluru', bangalore: 'Bengaluru', mumbai: 'Mumbai', bombay: 'Mumbai', delhi: 'Delhi',
  newdelhi: 'Delhi', hyderabad: 'Hyderabad', chennai: 'Chennai', madras: 'Chennai', pune: 'Pune', poona: 'Pune',
};
const DIET_NAMES: Record<string, string> = {
  veg: 'veg', vegetarian: 'veg', pureveg: 'veg', jain: 'jain', eggetarian: 'eggetarian', eggitarian: 'eggetarian',
  nonveg: 'nonveg', nonvegetarian: 'nonveg',
};
/** Words that make an unknown argument look like a limit or a food rule. Dropping such a wish could harm the user. */
const RULE_WORDS = new Set(['budget', 'price', 'cost', 'spend', 'max', 'maximum', 'min', 'minimum', 'limit', 'time', 'minutes',
  'eta', 'within', 'under', 'diet', 'diets', 'dietary', 'veg', 'vegetarian', 'vegan', 'jain', 'nonveg', 'allergy', 'allergies',
  'allergen', 'allergens', 'allergic', 'intolerance', 'intolerances', 'intolerant', 'ingredient', 'ingredients',
  'restriction', 'restrictions', 'preference', 'preferences', 'halal', 'kosher', 'safe', 'safety', 'avoid', 'exclude', 'excluded', 'without']);
const WHOLE_NUMBER_FIELDS = new Set(['quantity', 'max_price', 'max_total', 'max_eta_minutes']);

type Fields = Record<string, unknown>;
const isFields = (value: unknown): value is Fields => typeof value === 'object' && value !== null && !Array.isArray(value);
const plain = (name: string) => name.toLowerCase().replace(/[^a-z]/g, '');
const argumentsOf = (tool: string): string[] => (tool in TOOLS ? Object.keys(TOOLS[tool as ToolName].input.shape) : []);

const readName = (names: Record<string, string>, value: unknown): unknown => (
  typeof value === 'string' ? (names[plain(value)] ?? value) : value
);
export const readCity = (value: unknown): unknown => readName(CITY_NAMES, value);

function readValue(name: string, value: unknown): unknown {
  if (name === 'city') return readCity(value);
  if (name === 'diet') return readName(DIET_NAMES, value);
  if (name === 'exclude_allergens' && typeof value === 'string') return value.split(/[,;]|\band\b/).map((word) => word.trim()).filter(Boolean);
  if (name.endsWith('_id') && typeof value === 'number') return String(value);
  if (WHOLE_NUMBER_FIELDS.has(name) && typeof value === 'string' && /^\d+$/.test(value) && Number.isSafeInteger(Number(value))) {
    return Number(value);
  }
  return value;
}

export function renameArguments(tool: string, args: Fields): Fields {
  const known = argumentsOf(tool);
  const result: Fields = {};
  for (const [key, value] of Object.entries(args)) {
    const target = known.includes(key) ? key
      : known.find((name) => plain(name) === plain(key) || OTHER_NAMES[name]?.some((other) => plain(other) === plain(key))
        || (key === 'id' && name === ID_OF_TOOL[tool]));
    // The exact name wins. A second name for the same argument stays as it is and is judged as unknown.
    const free = target && (target === key || (!(target in args) && !(target in result)));
    const name = free ? target : key;
    result[name] = readValue(name, value);
  }
  return result;
}

/** Takes one JSON-RPC message or a list of them and renames the arguments of tool calls only. */
export function renameInMessage(message: unknown): unknown {
  if (Array.isArray(message)) return message.map(renameInMessage);
  if (!isFields(message) || message.method !== 'tools/call' || !isFields(message.params)) return message;
  const { name, arguments: args } = message.params;
  if (typeof name !== 'string' || !isFields(args)) return message;
  return { ...message, params: { ...message.params, arguments: renameArguments(name, args) } };
}

export function looksLikeRule(name: string): boolean {
  const words = name.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().split(/[^a-z]+/);
  return words.some((word) => RULE_WORDS.has(word)) || parseAllergies(words).allergens.length > 0;
}

/** Splits what the SDK let through: arguments the tool has, harmless extras, and extras that look like a rule. */
export function sortArguments(tool: ToolName, args: Fields) {
  const known = argumentsOf(tool);
  const extras = Object.keys(args).filter((name) => !known.includes(name));
  return {
    input: Object.fromEntries(Object.entries(args).filter(([name]) => known.includes(name))),
    ignored: extras.filter((name) => !looksLikeRule(name)),
    unclear: extras.filter(looksLikeRule),
  };
}
