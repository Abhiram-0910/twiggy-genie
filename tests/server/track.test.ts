import { eq } from 'drizzle-orm';
import { expect, it } from 'vitest';
import * as cartRoute from '@/app/api/cart/route';
import * as itemsRoute from '@/app/api/group/friend/items/route';
import * as menuRoute from '@/app/api/group/friend/menu/route';
import * as joinRoute from '@/app/api/group/join/route';
import * as groupRoute from '@/app/api/group/route';
import * as orderRoute from '@/app/api/orders/[id]/route';
import * as trackRoute from '@/app/api/orders/[id]/track/route';
import type { ProfileInput } from '@/contract';
import { db } from '@/db/client';
import { order } from '@/db/schema';
import { deliveryPoint } from '@/domain/eta';
import { addToCart } from '@/server/cart';
import { catalog } from '@/server/catalog';
import { cancelOrder } from '@/server/orders';
import { placeOrder, previewOrder } from '@/server/checkout';
import { saveProfile } from '@/server/users';
import { must, newUser, pick, PROFILE } from './helpers';

const dish = pick(({ price }, open, city) => open && city === 'Bengaluru' && price < 2_000);
const kitchen = catalog.restaurants.find(({ id }) => id === dish.restaurant_id)!;
const HOME = { text: '12 MG Road', lat: 12.975, lng: 77.605 };
const params = (id = '') => ({ params: Promise.resolve({ id }) });
const ask = (method: string, bearer?: string, body?: unknown) => new Request('http://localhost/x', {
  method, headers: bearer ? { authorization: `Bearer ${bearer}` } : {}, body: body === undefined ? undefined : JSON.stringify(body),
});
const track = async (id: string, bearer?: string) => {
  const response = await trackRoute.GET(ask('GET', bearer), params(id));
  return { status: response.status, body: await response.json() };
};
async function ordered(over: Partial<ProfileInput> = {}) {
  const user = await newUser(over);
  must(await addToCart(user.id, { dish_id: dish.id, quantity: 1, replace_cart: false }));
  const bill = must(await previewOrder(user.id, {}));
  return { ...user, bill, order: must(await placeOrder(user.id, bill.confirmation_id)) };
}

it('gives kitchen, own place, minutes and distance of the bill', async () => {
  const { token, order: { order_id, placed_at }, bill: { receipt: { delivery } } } = await ordered({ address: HOME });
  const { status, body } = await track(order_id, token);
  expect(status).toBe(200);
  expect(body.track).toMatchObject({
    order_id, placed_at, status: 'PLACED', kitchen_name: kitchen.name, address: HOME.text, measured_to: 'address',
    places: { kitchen: { lat: kitchen.lat, lng: kitchen.lng }, destination: { lat: HOME.lat, lng: HOME.lng } },
    eta_minutes: delivery.eta_minutes, prep_minutes: delivery.prep_minutes, travel_minutes: delivery.travel_minutes, distance_km: delivery.distance_km,
  });
  expect(Date.parse(body.track.as_of)).toBeGreaterThanOrEqual(Date.parse(placed_at));
});

it('says that the city middle was meant when the address has no place', async () => {
  const { token, order: { order_id } } = await ordered({ address: { ...HOME, lat: null, lng: null } });
  const { lat, lng } = deliveryPoint(catalog.restaurants, PROFILE);
  expect((await track(order_id, token)).body.track).toMatchObject({ measured_to: 'city_middle', places: { destination: { lat, lng } } });
});

it('does not move a running order when the profile changes', async () => {
  const { id, token, order: { order_id } } = await ordered({ address: HOME });
  const before = (await track(order_id, token)).body.track;
  await saveProfile(id, { ...PROFILE, city: 'Pune', address: { text: 'Pune', lat: 18.5, lng: 73.8 } });
  expect((await track(order_id, token)).body.track).toMatchObject({ places: before.places, address: HOME.text, eta_minutes: before.eta_minutes });
  expect((await track(order_id, token)).body.track.city).toBe('Bengaluru'); // the page names it: "Middle of Bengaluru"
});

it('has only the times for an order from before, and no places for a cancelled one', async () => {
  const old = await ordered({ address: HOME });
  const [row] = await db.select().from(order).where(eq(order.id, old.order.order_id));
  const { destination, ...receipt } = row!.receipt;
  expect(destination).toEqual({ lat: HOME.lat, lng: HOME.lng });
  await db.update(order).set({ receipt }).where(eq(order.id, old.order.order_id));
  expect((await track(old.order.order_id, old.token)).body.track).toMatchObject({ places: null, eta_minutes: old.order.eta_minutes });
  must(await cancelOrder(old.id, old.order.order_id));
  expect((await track(old.order.order_id, old.token)).body.track).toMatchObject({ status: 'CANCELLED', places: null, minutes_left: null });
});

it('is only for the owner: not for another user, a visitor or a friend of the group, and the order itself names no place', async () => {
  const host = await newUser({ address: HOME });
  await cartRoute.POST(ask('POST', host.token, { dish_id: dish.id }), params());
  const { link_token } = await (await groupRoute.POST(ask('POST', host.token), params())).json();
  const { friend_key } = await (await joinRoute.POST(ask('POST', link_token, { name: 'Ravi', diet: 'nonveg' }), params())).json();
  await itemsRoute.PUT(ask('PUT', friend_key, { dish_id: dish.id, quantity: 1 }), params());
  const seenByFriend = await (await menuRoute.GET(ask('GET', friend_key), params())).text();
  expect(seenByFriend).not.toMatch(/"lat"|"lng"|eta_minutes/);
  const { order_id } = must(await placeOrder(host.id, must(await previewOrder(host.id, {})).confirmation_id));
  expect((await track(order_id, host.token)).status).toBe(200);
  expect((await track(order_id, (await newUser()).token)).status).toBe(404);
  for (const secret of [undefined, friend_key, link_token]) expect((await track(order_id, secret)).status).toBe(401);
  expect(await (await orderRoute.GET(ask('GET', host.token), params(order_id))).text()).not.toMatch(/"lat"|destination/);
});
