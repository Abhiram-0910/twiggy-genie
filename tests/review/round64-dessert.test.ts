import { expect, it } from 'vitest';
import { addToCart, viewCart } from '@/server/cart';
import { catalog } from '@/server/catalog';
import { talk } from '../agent/fake';
import { must } from '../server/helpers';

it('removes the dessert named by the diner and leaves two other desserts on the bill', async () => {
  const { user, send } = await talk();
  const dishIds = ['D0157', 'D0153', 'D0159'];
  const dessert = catalog.dishes.find(({ id }) => id === dishIds[0])!;
  expect(catalog.restaurants.find(({ id }) => id === dessert.restaurant_id)?.cuisine).toBe('Desserts');
  for (const dish_id of dishIds) must(await addToCart(user.id, { dish_id, quantity: 1, replace_cart: false }));

  const result = await send('Remove the Gulab Jamun (Regular), please.', [
    [['view_cart']],
    (options) => {
      const last = options.prompt.at(-1);
      if (last?.role !== 'tool') throw new Error('The assistant did not read the cart');
      const part = last.content.find((entry) => entry.type === 'tool-result' && entry.toolName === 'view_cart');
      if (part?.type !== 'tool-result' || part.output.type !== 'json') throw new Error('The cart result was not JSON');
      const { items } = part.output.value as { items: { name: string; dish_id: string }[] };
      const named = items.find(({ name }) => name === 'Gulab Jamun (Regular)');
      if (!named) throw new Error('The named dessert was missing from the cart');
      return [['update_cart_item', { dish_id: named.dish_id, quantity: 0 }]];
    },
    [['preview_order']],
    'I removed the Gulab Jamun.',
  ]);
  const expected = dishIds.slice(1).sort();
  expect(result.receipt?.receipt.items.map(({ dish_id }) => dish_id).sort()).toEqual(expected);
  expect(must(await viewCart(user.id)).items.map(({ dish_id }) => dish_id).sort()).toEqual(expected);
});
