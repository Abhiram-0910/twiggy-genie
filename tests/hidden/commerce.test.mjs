import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { test } from 'node:test';
import { accepted, confirmation, diner, preview } from './mcp.mjs';

test('dataset filters and independently calculated ETA agree across search, preview and tracking', async (t) => {
  const user = await diner(t, { city: 'Bengaluru', diet: 'veg', allergens: ['peanut'], budget: 500 });
  // R001 (13.04221, 77.61355) to the mean of the 20 Bengaluru locations (12.9680135, 77.587095).
  // 8.73397 km × 1.3 × 60/25 = 27.24998 minutes, rounded up to 28. D0001 takes 10 minutes to prepare.
  const args = {
    cuisine: 'South Indian', query: 'Chaat Hub 1 Mysore Masala Dosa',
    max_price: 343, min_rating: 4.7, min_spice: 4, max_spice: 4, max_eta_minutes: 38,
  };
  const found = accepted(await user.search(args), 'search at the price and ETA cutoffs');
  const restaurant = found.restaurants.find(({ restaurant_id }) => restaurant_id === 'R001');
  const dish = restaurant.dishes.find(({ dish_id }) => dish_id === 'D0001');
  assert.equal(restaurant.rating, 4.7);
  assert.equal(dish.price, 343);
  assert.equal(dish.eta_minutes, 38);
  for (const cap of [{ max_price: 342 }, { max_eta_minutes: 37 }, { min_rating: 4.8 }]) {
    const reduced = accepted(await user.search({ ...args, ...cap }), 'search at a tighter cutoff');
    assert.ok(!reduced.restaurants.some(({ dishes }) => dishes.some(({ dish_id }) => dish_id === 'D0001')));
  }

  accepted(await user.add('D0001'), 'add the matching dish');
  const shown = await preview(user);
  assert.deepEqual(shown.receipt.delivery, {
    eta_minutes: 38, prep_minutes: 10, travel_minutes: 28, distance_km: 8.7, measured_to: 'city_middle', address: null,
  });
  const order = accepted(await user.place(confirmation(shown)), 'confirm the shown receipt');
  const tracked = accepted(await user.track(order.order_id), 'track the order');
  assert.equal(tracked.eta_minutes, 38);
  assert.equal(tracked.status, 'PLACED');
});

test('the stream visits every simulator status and ends at delivery', { timeout: 260_000 }, async (t) => {
  const user = await diner(t);
  const clock = process.env.HIDDEN_CLOCK_FILE;
  if (clock) t.after(() => writeFileSync(clock, '0'));
  accepted(await user.add('D0001'), 'add a dish for tracking');
  const order = accepted(await user.place(confirmation(await preview(user))), 'place the order for tracking');
  const response = await user.request(`/api/orders/${order.order_id}/stream`, { signal: AbortSignal.timeout(260_000) });
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /^text\/event-stream/);
  const expected = [
    ['PLACED', 60], ['ACCEPTED', 90], ['PREPARING', 150], ['OUT_FOR_DELIVERY', 240], ['DELIVERED', null],
  ];
  let pending = '';
  for await (const chunk of response.body.pipeThrough(new TextDecoderStream())) {
    pending += chunk;
    let end;
    while ((end = pending.indexOf('\n\n')) !== -1) {
      const frame = pending.slice(0, end);
      pending = pending.slice(end + 2);
      if (!frame.startsWith('data: ')) continue;
      const [status, advanceTo] = expected.shift();
      const reported = JSON.parse(frame.slice(6));
      assert.equal(reported.order_id, order.order_id);
      assert.equal(reported.status, status);
      if (clock && advanceTo !== null) writeFileSync(clock, String(advanceTo * 1000 + 100));
    }
  }
  assert.deepEqual(expected, []);
});
