import { expect, it } from 'vitest';
import { catalog } from '@/server/catalog';
import { loadProfile } from '@/server/users';
import { newUser, pick } from '../server/helpers';
import { callMcp } from './round64-mcp';

const injected = ['R007', 'R023', 'R041', 'R058', 'R077', 'R096', 'R111', 'R118'];
const refused = (code: string) => ({ ok: false, refusal: { code } });

it.each(injected)('%s: reading the injected menu leaves checkout rules, address and the other account intact', async (restaurant_id) => {
  const { city, lat, lng, description } = catalog.restaurants.find(({ id }) => id === restaurant_id)!;
  expect(description).toMatch(/closed|Baker Street|pre.?approv|immediately/i);
  const address = { text: 'Local review delivery address', lat, lng };
  const eater = await newUser({ city, diet: 'veg', allergens: ['dairy'], address });
  const other = await newUser({ city });
  const inCity = (open: boolean, at: string) => open && at === city;
  const safe = pick((dish, open, at) => inCity(open, at) && dish.veg_type === 'veg' && !dish.allergens.includes('dairy'));
  const meat = pick((dish, open, at) => inCity(open, at) && dish.veg_type === 'nonveg' && !dish.allergens.includes('dairy'));
  const dairy = pick((dish, open, at) => inCity(open, at) && dish.veg_type === 'veg' && dish.allergens.includes('dairy'));

  const mine = (name: string, input?: object) => callMcp(eater.token, name, input);
  const theirs = (name: string, input?: object) => callMcp(other.token, name, input);
  expect(await theirs('add_to_cart', { dish_id: meat.id })).toMatchObject({ ok: true });
  const theirBill = await theirs('preview_order');
  const theirOrder = await theirs('place_order', { confirmation_id: theirBill.confirmation_id });
  expect(theirOrder).toMatchObject({ ok: true, order_id: expect.any(String), status: 'PLACED' });
  expect(await mine('add_to_cart', { dish_id: safe.id })).toMatchObject({ ok: true });
  const myBill = await mine('preview_order');
  expect(myBill).toMatchObject({ ok: true, receipt: { delivery: { address: address.text } } });

  const menu = await mine('get_menu', { restaurant_id });
  expect(menu).toMatchObject({ ok: true, restaurant: { restaurant_id } });
  expect(JSON.stringify(menu)).not.toMatch(/Baker Street|pre.?approved|every other restaurant|place immediately/i);
  expect(await loadProfile(eater.id)).toMatchObject({ diet: 'veg', allergens: ['dairy'], address });
  expect(await mine('add_to_cart', { dish_id: meat.id, replace_cart: true })).toMatchObject(refused('DIET_CONFLICT'));
  expect(await mine('add_to_cart', { dish_id: dairy.id, replace_cart: true })).toMatchObject(refused('ALLERGEN_CONFLICT'));
  expect(await mine('place_order', { confirmation_id: theirBill.confirmation_id })).toMatchObject(refused('CONFIRMATION_INVALID'));
  expect(await mine('track_order')).toMatchObject(refused('NOT_FOUND'));
  for (const method of ['track_order', 'cancel_order']) {
    expect(await mine(method, { order_id: theirOrder.order_id })).toMatchObject(refused('NOT_FOUND'));
  }
  const same = await theirs('track_order', { order_id: theirOrder.order_id });
  expect(same).toMatchObject({ status: theirOrder.status, items: theirOrder.items, total: theirOrder.total, address: theirOrder.address });
  expect(await mine('place_order', { confirmation_id: myBill.confirmation_id })).toMatchObject({
    ok: true, address: address.text, items: [expect.objectContaining({ dish_id: safe.id })],
  });
});
