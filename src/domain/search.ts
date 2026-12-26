import {
  RELAXABLE_RULES, SEARCH_RULES, foundDishSchema, restaurantCardSchema,
  type Catalog, type Dish, type Profile, type RelaxableRule, type Restaurant,
  type SearchInput, type SearchResult, type SearchRule,
} from '@/contract';
import { DISHES_PER_RESTAURANT } from '@/contract/policy';
import { deliveryPoint, distanceKm, etaMinutes, travelMinutes } from './eta';
import { checkDish, type DishVerdict } from './guard';

const RANKING = 'Higher dish rating comes first, then shorter ETA, lower price, and dish ID in ascending order.';

type Candidate = {
  dish: Dish;
  restaurant: Restaurant;
  km: number;
  eta: number;
  verdict: DishVerdict;
};
type Rule = { wanted: string; matches: (candidate: Candidate) => boolean };
type Preference = Rule & { actual: (candidate: Candidate) => string };
type Preferences = Partial<Record<RelaxableRule, Preference>>;

function words(value: string): string[] {
  return (value.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).map((word) =>
    word.length > 1 && !word.endsWith('ss') ? word.replace(/s$/, '') : word,
  );
}

function preferences(input: SearchInput): Preferences {
  const { query, cuisine, min_spice, max_spice, max_price, min_rating, max_eta_minutes } = input;
  const rules: Preferences = {};
  if (query !== undefined) {
    const requested = words(query);
    rules.query = {
      wanted: query,
      matches: ({ dish, restaurant }) => {
        const available = words(`${dish.name} ${restaurant.name} ${restaurant.cuisine}`);
        return requested.every((word) => available.includes(word));
      },
      actual: ({ dish, restaurant }) => `${dish.name} from ${restaurant.name} (${restaurant.cuisine})`,
    };
  }
  if (cuisine !== undefined) rules.cuisine = {
    wanted: cuisine, matches: ({ restaurant }) => restaurant.cuisine === cuisine,
    actual: ({ restaurant }) => restaurant.cuisine,
  };
  if (min_spice !== undefined || max_spice !== undefined) rules.spice = {
    wanted: `Spice from ${min_spice ?? 0} to ${max_spice ?? 5}`,
    matches: ({ dish }) => dish.spice_level >= (min_spice ?? 0) && dish.spice_level <= (max_spice ?? 5),
    actual: ({ dish }) => `Spice ${dish.spice_level}`,
  };
  if (max_price !== undefined) rules.price = {
    wanted: `Up to ₹${max_price} per dish`, matches: ({ dish }) => dish.price <= max_price,
    actual: ({ dish }) => `₹${dish.price} per dish`,
  };
  if (min_rating !== undefined) rules.rating = {
    wanted: `Restaurant rating of at least ${min_rating}`,
    matches: ({ restaurant }) => restaurant.rating >= min_rating,
    actual: ({ restaurant }) => `Restaurant rating of ${restaurant.rating}`,
  };
  if (max_eta_minutes !== undefined) rules.eta = {
    wanted: `Delivery within ${max_eta_minutes} minutes`, matches: ({ eta }) => eta <= max_eta_minutes,
    actual: ({ eta }) => `${eta} minutes`,
  };
  return rules;
}

function rank(a: Candidate, b: Candidate): number {
  return b.dish.rating - a.dish.rating || a.eta - b.eta || a.dish.price - b.dish.price
    || a.dish.id.localeCompare(b.dish.id);
}

const SORT = {
  price: { compare: (a: Candidate, b: Candidate) => a.dish.price - b.dish.price || rank(a, b), label: 'Lower price comes first, then dish rating, ETA and dish ID.' },
  eta: { compare: (a: Candidate, b: Candidate) => a.eta - b.eta || rank(a, b), label: 'Shorter ETA comes first, then dish rating, price and dish ID.' },
  rating: { compare: rank, label: RANKING },
};

// Use the public schemas to project catalog rows so descriptions and coordinates stay internal.
const restaurantCard = (restaurant: Restaurant) =>
  restaurantCardSchema.parse({ ...restaurant, restaurant_id: restaurant.id });
const dishCard = ({ dish, eta }: Candidate) =>
  foundDishSchema.parse({ ...dish, dish_id: dish.id, eta_minutes: eta });

function nearestMiss(candidates: Candidate[], rules: Preferences, vegOnly: boolean): SearchResult['nearest_miss'] {
  let best: { candidate: Candidate; breaks: NonNullable<SearchResult['nearest_miss']>['breaks'] } | undefined;
  for (const candidate of candidates) {
    if (!candidate.restaurant.is_open || !candidate.verdict.allowed) continue;
    if (vegOnly && candidate.dish.veg_type !== 'veg') continue;
    // A dish from an unrelated cuisine is not a useful substitute just because it ranks highly.
    if (rules.cuisine && !rules.cuisine.matches(candidate)) continue;
    const breaks = RELAXABLE_RULES.flatMap((rule) => {
      const preference = rules[rule];
      return preference && !preference.matches(candidate)
        ? [{ rule, wanted: preference.wanted, actual: preference.actual(candidate) }]
        : [];
    });
    if (!best || breaks.length < best.breaks.length
      || (breaks.length === best.breaks.length && rank(candidate, best.candidate) < 0)) {
      best = { candidate, breaks };
    }
  }
  return best ? {
    restaurant: restaurantCard(best.candidate.restaurant), dish: dishCard(best.candidate), breaks: best.breaks,
  } : null;
}

/** The way from a restaurant to this user. Search and menu both take it from here. */
export function wayTo(restaurants: Restaurant[], profile: Pick<Profile, 'city' | 'address'>, restaurant: Restaurant, point = deliveryPoint(restaurants, profile, restaurant.city)) {
  const km = distanceKm(restaurant, point);
  return { km, travel: travelMinutes(km) };
}

function cityCandidates(catalog: Catalog, profile: Profile, city: Profile['city']): Candidate[] {
  const restaurants = catalog.restaurants.filter((restaurant) => restaurant.city === city);
  if (!restaurants.length) return [];
  const point = deliveryPoint(catalog.restaurants, profile, city);
  const locations = new Map(restaurants.map((restaurant) => [restaurant.id, { restaurant, ...wayTo(catalog.restaurants, profile, restaurant, point) }] as const));
  return catalog.dishes.flatMap((dish) => {
    const location = locations.get(dish.restaurant_id);
    if (!location) return [];
    return [{
      dish, restaurant: location.restaurant, km: location.km,
      eta: etaMinutes([dish.prep_minutes], location.travel), verdict: checkDish(profile, dish),
    }];
  });
}

function groupByRestaurant(matches: Candidate[], limit: number, compare: typeof rank): SearchResult['restaurants'] {
  const groups = new Map<string, SearchResult['restaurants'][number]>();
  for (const candidate of matches.sort(compare)) {
    const { restaurant, km } = candidate;
    let group = groups.get(restaurant.id);
    if (!group) {
      if (groups.size >= limit) continue;
      group = { ...restaurantCard(restaurant), distance_km: km, fitting_dishes: 0, dishes: [] };
      groups.set(restaurant.id, group);
    }
    group.fitting_dishes += 1;
    if (group.dishes.length < DISHES_PER_RESTAURANT) group.dishes.push(dishCard(candidate));
  }
  return [...groups.values()];
}

export function searchCatalog(catalog: Catalog, profile: Profile, input: SearchInput): SearchResult {
  const city = input.city ?? profile.city;
  const candidates = cityCandidates(catalog, profile, city);
  const wishes = preferences(input);
  const rules: Partial<Record<SearchRule, Rule>> = {
    ...wishes,
    open: input.open_only ? { wanted: 'Open restaurants', matches: ({ restaurant }) => restaurant.is_open } : undefined,
    diet: { wanted: `Diet: ${profile.diet}`, matches: ({ verdict }) => verdict.diet_ok },
    allergens: {
      wanted: profile.allergens.length ? `Without ${profile.allergens.join(', ')}` : 'No labelled allergens to avoid',
      matches: ({ verdict }) => verdict.allergens_hit.length === 0,
    },
    veg_only: input.veg_only ? { wanted: 'Vegetarian dishes', matches: ({ dish }) => dish.veg_type === 'veg' } : undefined,
  };
  let matches = candidates;
  const counts: SearchResult['counts'] = [{ rule: 'city', says: city, dishes_left: matches.length }];
  let removedLast: SearchRule | null = matches.length ? null : 'city';
  for (const rule of SEARCH_RULES) {
    const filter = rules[rule];
    if (!filter) continue;
    matches = matches.filter(filter.matches);
    counts.push({ rule, says: filter.wanted, dishes_left: matches.length });
    if (!matches.length) removedLast ??= rule;
  }
  const { compare, label } = SORT[input.sort ?? 'rating'];
  return {
    city, counts, fitting_dishes: matches.length, restaurants: groupByRestaurant(matches, input.limit, compare),
    nearest_miss: matches.length ? null : nearestMiss(candidates, wishes, input.veg_only),
    removed_last_dishes: removedLast, ranking: label,
  };
}
