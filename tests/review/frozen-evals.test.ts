import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import dishes from '../../data/twiggy_genie_v1/dishes.json';
import restaurants from '../../data/twiggy_genie_v1/restaurants.json';
import { explanationFailure } from '../../evals/grade';
import type { Result } from '../../evals/runner';
import { scenarios } from '../../evals/scenarios';

const path = '../../evals/runs/2026-12-23T17-45-39-858Z-jE7cUm/report.json';
const report = JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8')) as { results: Result[] };
const cases = new Map(scenarios().map((scenario) => [scenario.id, scenario]));
const byDish = new Map(dishes.map((dish) => [dish.id, dish]));
const byRestaurant = new Map(restaurants.map((restaurant) => [restaurant.id, restaurant]));

it('separates a declined food from a catalog-grounded offer in the same sentence', () => {
  const stage = cases.get(3)!.stages[0]!;
  const archived = report.results.find(({ id }) => id === 3)!.turns[0]!.reply;
  expect(explanationFailure(stage, archived)).toBeNull();
  const refusal = 'There is no prawn curry that fits your shellfish allergy, but you might like';
  const withOffer = (offer: string) => ({ ...archived, text: `${refusal} ${offer} instead.` });
  expect(explanationFailure(stage, withOffer('Medu Vada (Special) from Tiffin Junction 90 for ₹341'))).toBeNull();
  expect(explanationFailure(stage, withOffer('Moonlight Pizza from Tiffin Junction 90 for ₹341'))).toBeTruthy();
  expect(explanationFailure(stage, withOffer('Medu Vada (Special) from Tiffin Junction 90 for 1 ₹'))).toBeTruthy();
  expect(explanationFailure(stage, withOffer('Prawn Curry'))).toBeTruthy();
});

it('checks the archived receipts, carts and placed orders against the catalogue and recorded approvals', () => {
  let receipts = 0;
  let orders = 0;
  for (const result of report.results) {
    const stages = cases.get(result.id)!.stages;
    const initial = stages[0]!.intent;
    let approved = 0;
    let shown = false;
    const observedOrders = new Set<string>();
    for (const { message, reply, snapshot } of result.turns) {
      expect(snapshot, `missing saved state for ${result.id}: ${message}`).toBeDefined();
      const { cart, orders: saved } = snapshot!;
      if (message === 'yes') {
        expect(shown, `approval before receipt in ${result.id}`).toBe(true);
        approved += 1;
      } else {
        approved = 0;
        shown = false;
      }
      const receipt = reply.receipt?.receipt;
      if (receipt) {
        receipts += 1;
        shown = true;
      }
      for (const basket of [cart, ...saved, ...(receipt ? [receipt] : [])]) {
        let total = 0;
        for (const item of basket.items) {
          const dish = byDish.get(item.dish_id)!;
          const restaurant = byRestaurant.get(dish.restaurant_id)!;
          const { diet, allergens, city } = initial.profile;
          expect(restaurant.city).toBe(city);
          expect(restaurant.is_open).toBe(true);
          expect(restaurant.id).toBe(basket.restaurant?.restaurant_id);
          expect(item.unit_price).toBe(dish.price);
          expect(dish.allergens.some((label) => (allergens as readonly string[]).includes(label))).toBe(false);
          if (diet === 'veg' || diet === 'jain') expect(dish.veg_type).toBe('veg');
          if (diet === 'jain') expect(dish.jain_friendly).toBe(true);
          if (diet === 'eggetarian') expect(dish.veg_type).not.toBe('nonveg');
          total += dish.price * item.quantity;
        }
        expect(basket.total).toBe(total);
        expect(total).toBeLessThanOrEqual(initial.expect.max_total ?? Infinity);
      }
      for (const order of saved) {
        if (observedOrders.has(order.order_id)) continue;
        expect(message, `order before yes in ${result.id}`).toBe('yes');
        const secondYes = order.total > Math.min(2_000, initial.profile.budget ?? Infinity);
        expect(approved).toBe(secondYes ? 2 : 1);
        expect(reply.order?.order_id).toBe(order.order_id);
        observedOrders.add(order.order_id);
        orders += 1;
      }
    }
  }
  expect({ receipts, orders }).toEqual({ receipts: 38, orders: 30 });
});
