import Link from 'next/link';
import dishesData from '../../../data/twiggy_genie_v1/dishes.json';
import restaurantsData from '../../../data/twiggy_genie_v1/restaurants.json';
import {
  ALLERGENS,
  CITIES,
  DIETS,
  type Catalog,
  type Preview,
  type Profile,
  type RestaurantCard,
} from '@/contract';
import { deliveryPoint, distanceKm, etaMinutes, travelMinutes } from '@/domain/eta';
import { buildReceipt } from '@/domain/receipt';
import { searchCatalog } from '@/domain/search';
import { GuestStartButton } from '@/components/GuestStartButton';
import { ProofReceipt } from '@/components/ProofReceipt';
import { DEFAULT_CHAT_PROMPT, parseChatSearch } from '@/components/lib/parse-request';

function buildHomeExampleBill(): { preview: Preview; totalChecked: number; fittingCount: number } {
  const catalog = { restaurants: restaurantsData, dishes: dishesData } as Catalog;
  const parsed = parseChatSearch(DEFAULT_CHAT_PROMPT).input;
  const profile: Profile = {
    city: 'Bengaluru',
    diet: parsed.diet ?? 'veg',
    allergens: ['peanut'],
    unlabelled_allergies: [],
    budget: 500,
    address: null,
  };
  const result = searchCatalog(catalog, profile, {
    ...parsed,
    city: 'Bengaluru',
    veg_only: parsed.veg_only ?? false,
    open_only: true,
    limit: 10,
  });

  const topRestaurantGroup = result.restaurants[0]!;
  const topDishCard = topRestaurantGroup.dishes[0]!;
  const restaurant = catalog.restaurants.find((r) => r.id === topRestaurantGroup.restaurant_id)!;
  const dish = catalog.dishes.find((d) => d.id === topDishCard.dish_id)!;

  const point = deliveryPoint(catalog.restaurants, profile, 'Bengaluru');
  const km = distanceKm(restaurant, point);
  const travel = travelMinutes(km);
  const restaurantCard: RestaurantCard = {
    restaurant_id: restaurant.id,
    name: restaurant.name,
    city: restaurant.city,
    cuisine: restaurant.cuisine,
    rating: restaurant.rating,
    open_hours: restaurant.open_hours,
    is_open: restaurant.is_open,
    price_band: restaurant.price_band,
  };

  const receipt = buildReceipt({
    profile,
    asked_for: {
      diet: 'veg',
      allergens: ['peanut'],
      unlabelled_allergies: [],
    },
    restaurant: restaurantCard,
    lines: [{ dish, quantity: 1 }],
    kitchen: catalog.dishes.filter((d) => d.restaurant_id === restaurant.id),
    delivery: {
      eta_minutes: etaMinutes([dish.prep_minutes], travel),
      prep_minutes: dish.prep_minutes,
      travel_minutes: travel,
      distance_km: Math.round(km * 10) / 10,
      measured_to: point.source,
      address: null,
    },
    max_total: parsed.max_price ?? null,
    max_eta_minutes: parsed.max_eta_minutes ?? null,
  });

  return {
    preview: {
      confirmation_id: `ex_${dish.id}`,
      expires_at: '2026-12-23T12:00:00.000Z',
      receipt,
    },
    totalChecked: result.counts[0]?.dishes_left ?? 500,
    fittingCount: result.fitting_dishes,
  };
}

export default function HomePage() {
  const { preview, totalChecked, fittingCount } = buildHomeExampleBill();

  return (
    <div>
      <section className="container-ledger min-h-[calc(100svh-4rem)] flex items-center py-[var(--space-lg)] lg:py-[var(--space-xl)]">
        <div className="w-full grid grid-cols-1 items-start gap-[var(--space-lg)] lg:gap-[var(--space-xl)] lg:grid-cols-12">
          <div className="lg:col-span-6 flex flex-col gap-[var(--space-md)] min-w-0">
            <h1 className="text-[clamp(2rem,4vw,3.35rem)] leading-[1.06] tracking-[-0.03em] max-w-[18ch]">
              Order food with proof before yes.
            </h1>
            <p className="max-w-[44ch] text-base sm:text-lg text-[var(--color-ink-2)]">
              Every diet, allergy, and rupee limit checked on a bill before you say yes.
            </p>
            <GuestStartButton showPromptBox />
          </div>

          <div className="lg:col-span-6 min-w-0">
            <figure
              aria-label="Example cash memo built by our code from the real dataset"
              className="m-0"
            >
              <figcaption className="mb-[var(--space-xs)] flex flex-wrap items-baseline justify-between gap-[var(--space-xs)] text-xs sm:text-sm text-[var(--color-ink-2)]">
                <span className="font-semibold text-[var(--color-ink)]">
                  Example bill from our code and real data
                </span>
                <span className="tabular">
                  {totalChecked} dishes checked, {fittingCount} fit
                </span>
              </figcaption>
              <ProofReceipt preview={preview} isExample />
            </figure>
          </div>
        </div>
      </section>

      <section className="bg-[var(--color-paper-2)] py-[var(--space-3xl)]">
        <div className="container-ledger">
          <h2 className="text-[clamp(1.75rem,3vw,2.5rem)] leading-[1.1] tracking-[-0.02em]">
            What the kitchen rules cover
          </h2>
          <dl className="mt-[var(--space-lg)] grid grid-cols-1 gap-[var(--space-xl)] md:grid-cols-3 border-t border-[var(--color-rule)] pt-[var(--space-lg)]">
            <div>
              <dt className="font-semibold text-base text-[var(--color-ink)]">Six Indian cities</dt>
              <dd className="mt-[var(--space-xs)] text-base text-[var(--color-ink-2)]">
                {CITIES.join(', ')}. One restaurant per cart; cross-city orders are refused.
              </dd>
            </div>
            <div>
              <dt className="font-semibold text-base text-[var(--color-ink)]">Four diet profiles</dt>
              <dd className="mt-[var(--space-xs)] text-base text-[var(--color-ink-2)]">
                {DIETS.join(', ')}. Diet and allergen rules stay active in every search and cart check.
              </dd>
            </div>
            <div>
              <dt className="font-semibold text-base text-[var(--color-ink)]">Seven labelled allergens</dt>
              <dd className="mt-[var(--space-xs)] text-base text-[var(--color-ink-2)]">
                {ALLERGENS.map((a) => a.replace('_', ' ')).join(', ')}. Anything else stays listed as not labelled.
              </dd>
            </div>
          </dl>
          <div className="mt-[var(--space-xl)] flex flex-wrap items-center gap-[var(--space-md)] border-t border-[var(--color-rule)] pt-[var(--space-lg)]">
            <p className="text-base text-[var(--color-ink-2)]">
              Save your address, budget, and MCP tokens across sessions:
            </p>
            <div className="flex flex-wrap gap-[var(--space-sm)]">
              <Link href="/signup" className="btn-quiet">Sign up</Link>
              <Link href="/login" className="btn-quiet">Log in</Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}