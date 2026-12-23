import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import dishes from '../../data/twiggy_genie_v1/dishes.json';
import restaurants from '../../data/twiggy_genie_v1/restaurants.json';
import { CITIES, friendItemInputSchema, TOOLS } from '@/contract';
import { MAX_QUANTITY } from '@/contract/policy';

it('gets dish, restaurant and city names in server code from the seed catalogue', () => {
  const names = [...new Set([
    ...dishes.map(({ name }) => name),
    ...restaurants.flatMap(({ name, city }) => [name, city]),
  ])].sort((a, b) => b.length - a.length);
  const literals = names.map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const exact = new RegExp(`(?<![\\p{L}\\p{N}])(?:${literals.join('|')})(?![\\p{L}\\p{N}])`, 'iu');
  const files = ['agent', 'contract', 'domain', 'server', 'app/api', 'app/mcp'].flatMap((folder) => {
    const path = join('src', folder);
    return readdirSync(path, { recursive: true, encoding: 'utf8' }).filter((file) => file.endsWith('.ts'))
      .map((file) => join(path, file));
  });
  const matches = files.flatMap((file) => {
    const found = readFileSync(file, 'utf8').match(exact);
    return found ? [`${file}: ${found[0]}`] : [];
  });
  expect(matches).toEqual([]);
  expect(new Set(CITIES)).toEqual(new Set(restaurants.map(({ city }) => city)));
});

it('uses the same quantity ceiling in host and friend carts', () => {
  for (const schema of [TOOLS.add_to_cart.input, TOOLS.update_cart_item.input, friendItemInputSchema]) {
    expect(schema.safeParse({ dish_id: 'D0001', quantity: MAX_QUANTITY }).success).toBe(true);
    expect(schema.safeParse({ dish_id: 'D0001', quantity: MAX_QUANTITY + 1 }).success).toBe(false);
  }
});
