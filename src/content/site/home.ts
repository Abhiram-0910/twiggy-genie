import {
  CITIES,
  type Profile,
  type SearchInput,
  publishedTools,
  searchInputSchema,
} from '@/contract';
import {
  ASK_AGAIN_ABOVE,
  CONFIRMATION_MINUTES,
  GROUP_HOURS,
  MAX_FRIENDS,
} from '@/contract/policy';
import { sentencesIn } from '@/agent/sentences';
import { deliveryPoint, distanceKm, etaMinutes, travelMinutes } from '@/domain/eta';
import { buildReceipt } from '@/domain/receipt';
import { searchCatalog } from '@/domain/search';
import { catalog, toRestaurantCard } from '@/server/catalog';

import { EXAMPLE_WISH, SAMPLE_WISHES } from './wishes';

export { EXAMPLE_WISH, SAMPLE_WISHES };

export type HomeData = ReturnType<typeof getHomeData>;

/** Real search funnel and real five-check bill computed directly from the contest dataset. */
export function getHomeData() {
  const profile: Profile = {
    city: 'Bengaluru',
    diet: 'veg',
    allergens: ['peanut'],
    unlabelled_allergies: [],
    budget: 500,
    address: null,
  };
  const input: SearchInput = searchInputSchema.parse({
    min_spice: 3,
    max_price: 300,
    max_eta_minutes: 30,
    veg_only: true,
    exclude_allergens: ['peanut'],
    diet: 'veg',
  });

  const search = searchCatalog(catalog, profile, input);
  const topRestaurant = search.restaurants[0]!;
  const topDishCard = topRestaurant.dishes[0]!;
  const rawRestaurant = catalog.restaurants.find((r) => r.id === topRestaurant.restaurant_id)!;
  const rawDish = catalog.dishes.find((d) => d.id === topDishCard.dish_id)!;

  const point = deliveryPoint(catalog.restaurants, profile);
  const km = distanceKm(rawRestaurant, point);
  const travel = travelMinutes(km);
  const receipt = buildReceipt({
    profile,
    asked_for: { diet: 'veg', allergens: ['peanut'], unlabelled_allergies: [] },
    restaurant: toRestaurantCard(rawRestaurant),
    lines: [{ dish: rawDish, quantity: 1 }],
    kitchen: catalog.dishes.filter((d) => d.restaurant_id === rawRestaurant.id),
    delivery: {
      eta_minutes: etaMinutes([rawDish.prep_minutes], travel),
      prep_minutes: rawDish.prep_minutes,
      travel_minutes: travel,
      distance_km: Math.round(km * 10) / 10,
      measured_to: point.source,
      address: null,
    },
    max_total: 300,
    max_eta_minutes: 30,
  });

  const tools = publishedTools();

  const languages = [
    {
      name: 'English',
      ask: 'order something spicy under ₹300, no peanuts',
      reply: sentencesIn('English').closing(receipt),
    },
    {
      name: 'Hinglish',
      ask: 'mujhe kuch teekha chahiye, 300 se kam, bina moongfali',
      reply: sentencesIn('Hinglish').closing(receipt),
    },
    {
      name: 'Hindi',
      ask: 'मुझे ₹300 से कम में कुछ तीखा चाहिए, मूंगफली नहीं',
      reply: sentencesIn('Hindi').closing(receipt),
    },
    {
      name: 'Telugu',
      ask: 'నాకు ₹300 లోపు కారం కావాలి, పల్లీలు వద్దు',
      reply: sentencesIn('Telugu').closing(receipt),
    },
  ];

  return {
    counts: {
      restaurants: catalog.restaurants.length,
      dishes: catalog.dishes.length,
      cities: CITIES.length,
      tools: tools.length,
      maxFriends: MAX_FRIENDS,
      groupHours: GROUP_HOURS,
      askAgainAbove: ASK_AGAIN_ABOVE,
      confirmationMinutes: CONFIRMATION_MINUTES,
    },
    search,
    receipt,
    languages,
    firstTry: {
      city: receipt.restaurant.city,
      cityDishes: search.counts[0]!.dishes_left,
      fittingDishes: search.fitting_dishes,
      restaurantId: receipt.restaurant.restaurant_id,
      restaurantName: receipt.restaurant.name,
      dishId: topDishCard.dish_id,
      dishName: topDishCard.name,
      total: receipt.total,
      etaMinutes: receipt.delivery.eta_minutes,
    },
  };
}
