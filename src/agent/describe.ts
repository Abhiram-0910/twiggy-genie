import type { Cart, ChatStep, FoundDish, Menu, Order, Preview, Refusal, RestaurantCard, SearchResult, ToolName } from '@/contract';
import { catalog } from '@/server/catalog';

type Args = Record<string, unknown>;

/** Dishes of friends carry their label in the name. Only the friend can change them. */
export const isFriendLine = (name: string) => / \(Friend \d+\)$/.test(name);

/** The name with its id, because names repeat within one restaurant. An id that does not exist stays alone. */
const named = (rows: { id: string; name: string }[], id: unknown) => {
  const found = rows.find((row) => row.id === id);
  return found ? `${found.name} (${found.id})` : String(id);
};

/** What a tool call does, in one sentence for the page. Written by code, so it says what is really sent. */
export function describeCall(tool: ToolName, args: Args): string {
  const rules = [
    args.city && `in ${args.city}`, args.query && `"${args.query}"`, args.cuisine, args.diet && `diet ${args.diet}`, args.veg_only === true && 'veg only',
    args.min_spice !== undefined && `spice ${args.min_spice} or more`, args.max_spice !== undefined && `spice ${args.max_spice} or less`,
    args.max_price !== undefined && `up to ₹${args.max_price} a dish`, args.max_total !== undefined && `up to ₹${args.max_total} in total`,
    args.min_rating !== undefined && `rated ${args.min_rating} or more`, args.max_eta_minutes !== undefined && `within ${args.max_eta_minutes} minutes`,
    Array.isArray(args.exclude_allergens) && args.exclude_allergens.length && `without ${args.exclude_allergens.join(', ')}`,
    args.sort === 'price' && 'cheapest first', args.sort === 'eta' && 'fastest first', args.sort === 'rating' && 'best rated first',
  ].filter(Boolean).join(', ');
  const withRules = (text: string) => (rules ? `${text}: ${rules}` : text);
  const dishName = named(catalog.dishes, args.dish_id);
  switch (tool) {
    case 'search_restaurants': return withRules('Searching');
    case 'get_menu': return `Reading the menu of ${named(catalog.restaurants, args.restaurant_id)}`;
    case 'add_to_cart': {
      const adding = `adding ${args.quantity ?? 1} x ${dishName}`;
      return withRules(args.replace_cart === true
        ? `Replacing the whole cart if the restaurant changes, then ${adding}`
        : `Adding ${args.quantity ?? 1} x ${dishName}`);
    }
    case 'update_cart_item': return Array.isArray(args.kitchen_requests) && args.quantity !== 0 ? `Writing down for the kitchen, ${dishName}: ${args.kitchen_requests.join(', ') || 'no requests'}` : args.quantity === 0 ? `Removing ${dishName}` : `Changing ${dishName} to ${args.quantity}`;
    case 'view_cart': return 'Looking at the cart';
    case 'preview_order': return withRules('Checking the cart for a receipt');
    case 'place_order': return 'Placing the order you said yes to';
    case 'track_order': return 'Checking the order';
    case 'cancel_order': return 'Cancelling the order';
  }
}

type Card = Pick<FoundDish, 'dish_id' | 'name' | 'price' | 'spice_level' | 'veg_type' | 'rating' | 'allergens'> & { eta_minutes?: number };
const dish = ({ dish_id, name, price, spice_level, veg_type, rating, allergens, eta_minutes }: Card, restaurant?: RestaurantCard) => ({
  dish_id, name, price, spice: spice_level, veg: veg_type, rating, allergens, ...(eta_minutes !== undefined && { eta_minutes }),
  ...(restaurant && { restaurant: `${restaurant.name} (${restaurant.restaurant_id})` }),
});
const lines = (items: Cart['items']) => items.map(({ dish_id, name, quantity, unit_price, spice_level, kitchen_requests }) => ({ dish_id, name, quantity, unit_price, spice: spice_level, ...(kitchen_requests && { asked_of_the_kitchen: kitchen_requests.map(({ text }) => text) }) }));

export const briefCart = (cart: Cart) => ({ restaurant: cart.restaurant?.name ?? null, items: lines(cart.items), total: cart.total });

type Facts = { ok: true } | { ok: false; refusal: Pick<Refusal, 'code' | 'message'> };

/** The numbers of a result for the list of steps on the page. */
export function resultOf(tool: ToolName, facts: Facts): ChatStep['result'] {
  switch (tool) {
    case 'search_restaurants': return { dishes: (facts as unknown as SearchResult).fitting_dishes };
    case 'get_menu': return { dishes: (facts as unknown as Menu).dishes.filter(({ allowed }) => allowed).length };
    case 'add_to_cart': case 'update_cart_item': case 'view_cart': return { in_cart: (facts as unknown as Cart).item_count, total: (facts as unknown as Cart).total };
    case 'preview_order': return { total: (facts as unknown as Preview).receipt.total };
    default: return { status: (facts as unknown as Order).status, total: (facts as unknown as Order).total };
  }
}

/**
 * The part of a result the model needs. A full search result is about ten times longer, and the page has it already.
 * A confirmation id is never in it.
 */
export function brief(tool: ToolName, facts: Facts): Args {
  if (!facts.ok) return { ok: false, refusal: { code: facts.refusal.code, message: facts.refusal.message } };
  switch (tool) {
    case 'search_restaurants': {
      const { restaurants, fitting_dishes, nearest_miss, removed_last_dishes, not_known } = facts as unknown as SearchResult;
      const perRestaurant = restaurants.length > 4 ? 2 : 5;
      return {
        ok: true, fitting_dishes,
        dishes: restaurants.flatMap((place) => place.dishes.slice(0, perRestaurant).map((found) => dish(found, place))).slice(0, 10),
        ...(!fitting_dishes && {
          removed_last_dishes, nearest_miss: nearest_miss && { dish: dish(nearest_miss.dish, nearest_miss.restaurant), breaks: nearest_miss.breaks },
        }),
        ...(restaurants[0] && { why_first: restaurants[0].why }),
        ...(not_known && { not_known }),
      };
    }
    case 'get_menu': {
      const { restaurant, dishes } = facts as unknown as Menu;
      return {
        ok: true, restaurant: restaurant.name, name_note: restaurant.name_note, is_open: restaurant.is_open, dishes: dishes.filter((row) => row.allowed).map((row) => dish(row)),
        not_for_this_user: dishes.filter((row) => !row.allowed).map((row) => row.name),
      };
    }
    case 'add_to_cart': case 'update_cart_item': case 'view_cart':
      return { ok: true, ...briefCart(facts as unknown as Cart) };
    case 'preview_order': {
      const { receipt } = facts as unknown as Preview;
      return {
        ok: true, receipt_shown_to_user: true, restaurant: receipt.restaurant.name, items: lines(receipt.items), total: receipt.total,
        eta_minutes: receipt.delivery.eta_minutes, not_known: receipt.not_known, second_question: receipt.second_question,
      };
    }
    default: {
      const { order_id, status, items, total, eta_minutes, can_cancel, kitchen_requests, waiting_for, waited_minutes } = facts as unknown as Order;
      return {
        ok: true, order_id, status, items, total, eta_minutes, can_cancel,
        ...(kitchen_requests && { waiting_for, waited_minutes, answers_of_the_kitchen: kitchen_requests.map(({ text, dish: of, answer, answered_by }) => ({ request: text, dish: of, answer, answered_by })) }),
      };
    }
  }
}
