import type { ToolName } from '@/contract';

/** Other names clients use for our arguments. The published schemas stay clean; this runs before the SDK checks them. */
const RENAMED: Record<string, string> = {
  restaurantId: 'restaurant_id', dishId: 'dish_id', item_id: 'dish_id', itemId: 'dish_id', qty: 'quantity',
  confirmationId: 'confirmation_id', orderId: 'order_id',
};
/** What a bare "id" means depends on the tool. */
const ID_OF_TOOL: Partial<Record<ToolName, string>> = {
  get_menu: 'restaurant_id', add_to_cart: 'dish_id', update_cart_item: 'dish_id',
  place_order: 'confirmation_id', track_order: 'order_id', cancel_order: 'order_id',
};
const CITY_NAMES: Record<string, string> = {
  bengaluru: 'Bengaluru', bangalore: 'Bengaluru', mumbai: 'Mumbai', bombay: 'Mumbai', delhi: 'Delhi',
  'new delhi': 'Delhi', hyderabad: 'Hyderabad', chennai: 'Chennai', madras: 'Chennai', pune: 'Pune', poona: 'Pune',
};

type Fields = Record<string, unknown>;
const isFields = (value: unknown): value is Fields => typeof value === 'object' && value !== null && !Array.isArray(value);

export function readCity(value: unknown): unknown {
  return typeof value === 'string' ? (CITY_NAMES[value.trim().toLowerCase()] ?? value) : value;
}

export function renameArguments(tool: string, args: Fields): Fields {
  const result: Fields = {};
  for (const [key, value] of Object.entries(args)) {
    const name = (key === 'id' ? ID_OF_TOOL[tool as ToolName] : RENAMED[key]) ?? key;
    // The dish id already says which restaurant it is.
    if (tool === 'add_to_cart' && name === 'restaurant_id') continue;
    // The exact name wins when a client sends both.
    if (name !== key && name in args) continue;
    result[name] = name.endsWith('_id') && typeof value === 'number' ? String(value) : value;
  }
  if ('city' in result) result.city = readCity(result.city);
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
