import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { dishSchema, evalTokenInputSchema, refuse, restaurantSchema, TOOLS } from '@/contract';
import dishes from '../../data/twiggy_genie_v1/dishes.json';
import intents from '../../data/twiggy_genie_v1/intents.json';
import restaurants from '../../data/twiggy_genie_v1/restaurants.json';

describe('contract', () => {
  it('accepts every row of the dataset unchanged', () => {
    expect(z.array(restaurantSchema).parse(restaurants)).toEqual(restaurants);
    expect(z.array(dishSchema).parse(dishes)).toEqual(dishes);
  });

  it('has the 8 tools of the brief plus update_cart_item', () => {
    expect(Object.keys(TOOLS).sort()).toEqual([
      'add_to_cart', 'cancel_order', 'get_menu', 'place_order', 'preview_order',
      'search_restaurants', 'track_order', 'update_cart_item', 'view_cart',
    ]);
  });

  it('publishes object schemas, and a refusal fits every output', () => {
    for (const [name, tool] of Object.entries(TOOLS)) {
      expect(z.toJSONSchema(tool.input, { io: 'input' }).type, name).toBe('object');
      expect(z.toJSONSchema(tool.output).type, name).toBe('object');
      expect(tool.output.safeParse(refuse('NOT_FOUND', 'x')).success, name).toBe(true);
    }
  });

  it('reports an unknown search limit instead of dropping it', () => {
    expect(TOOLS.search_restaurants.input.safeParse({ max_prize: 300 }).success).toBe(false);
  });

  it('takes the token body of the brief and the profile of every sample intent', () => {
    const brief = { diet: 'eggetarian', allergens: ['peanut'], city: 'Pune', budget: 500 };
    expect(evalTokenInputSchema.parse(brief)).toEqual(brief);
    for (const { profile } of intents) expect(evalTokenInputSchema.safeParse(profile).success).toBe(true);
  });
});
