import fs from 'node:fs';
import path from 'node:path';
import type {
  Cart,
  Catalog,
  Dish,
  Menu,
  Order,
  Preview,
  Profile,
  Restaurant,
  SearchResult,
} from '../../src/contract';
import { buildReceipt } from '../../src/domain/receipt';

const dataDir = path.resolve(process.cwd(), 'data/twiggy_genie_v1');

export const catalog: Catalog = {
  restaurants: JSON.parse(fs.readFileSync(path.join(dataDir, 'restaurants.json'), 'utf8')) as Restaurant[],
  dishes: JSON.parse(fs.readFileSync(path.join(dataDir, 'dishes.json'), 'utf8')) as Dish[],
};

export function findCachedChromium(): string | undefined {
  const home = process.env.HOME;
  if (!home) return undefined;
  const cacheDir = path.join(home, '.cache/ms-playwright');
  if (!fs.existsSync(cacheDir)) return undefined;
  const dirs = fs.readdirSync(cacheDir).filter((d) => d.startsWith('chromium_headless_shell-')).sort().reverse();
  for (const dir of dirs) {
    const candidate = path.join(cacheDir, dir, 'chrome-headless-shell-linux64/chrome-headless-shell');
    if (fs.existsSync(candidate)) return candidate;
  }
  return undefined;
}

export function dishById(id: string): Dish {
  const found = catalog.dishes.find((d) => d.id === id);
  if (!found) throw new Error(`Missing dish ${id}`);
  return found;
}

export function restaurantById(id: string): Restaurant {
  const found = catalog.restaurants.find((r) => r.id === id);
  if (!found) throw new Error(`Missing restaurant ${id}`);
  return found;
}

export function toRestaurantCard(r: Restaurant) {
  return {
    restaurant_id: r.id,
    name: r.name,
    city: r.city,
    cuisine: r.cuisine,
    rating: r.rating,
    open_hours: r.open_hours,
    is_open: r.is_open,
    price_band: r.price_band,
  };
}

export function toDishCard(d: Dish) {
  return {
    dish_id: d.id,
    name: d.name,
    veg_type: d.veg_type,
    jain_friendly: d.jain_friendly,
    spice_level: d.spice_level,
    allergens: d.allergens,
    price: d.price,
    prep_minutes: d.prep_minutes,
    rating: d.rating,
  };
}

/** The five dishes that the data has for the first wish of the brief in Bengaluru. */
export function buildBengaluruFiveResult(): SearchResult {
  const ids = ['D0618', 'D1815', 'D2114', 'D2421', 'D2707'];
  const dishes = ids.map(dishById);
  const byRest = new Map<string, Dish[]>();
  for (const d of dishes) {
    const list = byRest.get(d.restaurant_id) ?? [];
    list.push(d);
    byRest.set(d.restaurant_id, list);
  }

  const restaurants = [...byRest.entries()].map(([restId, list]) => {
    const rest = restaurantById(restId);
    return {
      ...toRestaurantCard(rest),
      distance_km: 2.1,
      fitting_dishes: list.length,
      dishes: list.map((d) => ({ ...toDishCard(d), eta_minutes: d.prep_minutes + 7 })),
    };
  });

  return {
    city: 'Bengaluru',
    restaurants,
    fitting_dishes: dishes.length,
    counts: [
      { rule: 'city', says: 'Bengaluru restaurants', dishes_left: 500 },
      { rule: 'open', says: 'Open now', dishes_left: 450 },
      { rule: 'diet', says: 'Fits veg diet', dishes_left: 358 },
      { rule: 'allergens', says: 'Without peanut', dishes_left: 291 },
      { rule: 'spice', says: 'Spice 3 or more', dishes_left: 98 },
      { rule: 'price', says: 'Up to ₹300', dishes_left: 60 },
      { rule: 'eta', says: 'Within 30 minutes', dishes_left: 5 },
    ],
    nearest_miss: null,
    removed_last_dishes: null,
    ranking: 'Sorted by dish rating, shorter ETA, lower price, then dish ID.',
  };
}

export function buildMenuFor(restaurantId: string, profile: Profile): Menu {
  const rest = restaurantById(restaurantId);
  const rows = catalog.dishes.filter((d) => d.restaurant_id === restaurantId);
  return {
    restaurant: toRestaurantCard(rest),
    dishes: rows.map((d) => {
      const vegOk = profile.diet !== 'veg' || d.veg_type === 'veg';
      const hitAllergen = d.allergens.filter((a) => profile.allergens.includes(a));
      const allowed = vegOk && hitAllergen.length === 0;
      const reasons: string[] = [];
      if (!vegOk) reasons.push(`it is ${d.veg_type}, your diet is ${profile.diet}`);
      if (hitAllergen.length) reasons.push(`it contains ${hitAllergen.join(', ')}`);
      return {
        ...toDishCard(d),
        allowed,
        why: allowed ? 'Fits your diet and allergens' : `Not for you: ${reasons.join('; ')}`,
      };
    }),
  };
}

export function buildCartFromDish(dish: Dish, quantity = 1): Cart {
  const rest = restaurantById(dish.restaurant_id);
  return {
    restaurant: toRestaurantCard(rest),
    items: [
      {
        dish_id: dish.id,
        name: dish.name,
        quantity,
        unit_price: dish.price,
        line_total: dish.price * quantity,
        veg_type: dish.veg_type,
        jain_friendly: dish.jain_friendly,
        spice_level: dish.spice_level,
        allergens: dish.allergens,
        prep_minutes: dish.prep_minutes,
      },
    ],
    item_count: quantity,
    total: dish.price * quantity,
  };
}

const FRIEND = / \((Friend (\d+))\)$/;
type Rules = Pick<Profile, 'diet' | 'allergens'>;
const ALL = ['dairy', 'gluten', 'soy', 'peanut', 'tree_nut', 'egg', 'shellfish'] as const;
/** Rules that somebody with these dishes can really have. The server lets no other dish into a cart. */
export function rulesFor(dishes: Dish[], avoids: readonly Profile['allergens'][number][] = ALL): Rules {
  const types = new Set(dishes.map(({ veg_type }) => veg_type));
  return {
    diet: types.has('nonveg') ? 'nonveg' : types.has('egg') ? 'eggetarian' : 'veg',
    allergens: avoids.filter((food) => !dishes.some(({ allergens }) => allergens.includes(food))),
  };
}

/** The receipt comes from the code of the server, so no sentence on an invented bill can contradict its dishes. */
export function buildPreviewFromCart(cart: Cart, secondNeeded = false, friends: Record<number, Rules> = {}): Preview {
  if (!cart.restaurant) throw new Error('Cart needs a restaurant');
  const lines = cart.items.map(({ dish_id, name, quantity }) => {
    const [, label, number] = name.match(FRIEND) ?? [];
    const dish = dishById(dish_id);
    const friend = label ? { label, number: Number(number), named_unlabelled: false, ...(friends[Number(number)] ?? rulesFor([dish])) } : null;
    return { dish, quantity, friend };
  });
  const own = lines.filter(({ friend }) => !friend).map(({ dish }) => dish);
  const prep = Math.max(...lines.map(({ dish }) => dish.prep_minutes));
  // The profile of the recording has 500. A bill that hides a budget of the profile cannot come from the server.
  const budget = secondNeeded ? Math.min(500, cart.total - 1) : 500;
  return {
    confirmation_id: 'conf_test_first_id_123456',
    expires_at: new Date(Date.now() + 10 * 60_000).toISOString(),
    receipt: buildReceipt({
      profile: { city: cart.restaurant.city, address: null, ...rulesFor(own, ['peanut']), unlabelled_allergies: ['sesame'], budget },
      restaurant: cart.restaurant, lines, kitchen: catalog.dishes.filter(({ restaurant_id }) => restaurant_id === cart.restaurant!.restaurant_id),
      delivery: { eta_minutes: prep + 7, prep_minutes: prep, travel_minutes: 7, distance_km: 2.1, measured_to: 'city_middle', address: null },
      max_total: cart.total <= 300 ? 300 : null, max_eta_minutes: prep + 7 <= 30 ? 30 : null,
    }),
  };
}

export function buildOrderFromCart(cart: Cart, status: Order['status'] = 'PLACED'): Order {
  if (!cart.restaurant) throw new Error('Cart needs a restaurant');
  return {
    order_id: 'ord_test_001',
    placed_at: new Date().toISOString(),
    status,
    next_status: status === 'PLACED' ? 'ACCEPTED' : null,
    seconds_to_next: status === 'PLACED' ? 45 : null,
    can_cancel: status === 'PLACED' || status === 'ACCEPTED',
    restaurant: { restaurant_id: cart.restaurant.restaurant_id, name: cart.restaurant.name },
    items: cart.items.map(({ dish_id, name, quantity, unit_price }) => ({
      dish_id,
      name,
      quantity,
      unit_price,
    })),
    total: cart.total,
    eta_minutes: cart.items[0]!.prep_minutes + 7,
    address: null,
    simulated: true,
  };
}
