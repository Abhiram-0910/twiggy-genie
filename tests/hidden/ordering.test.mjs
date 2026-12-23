import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import { test } from 'node:test';
import { accepted, cart, confirmation, diner, dishId, lines, noOrder, orderId, preview, refused } from './mcp.mjs';

// The contest catalog is the oracle. All operations use MCP and its advertised input schema.
const read = (name) => JSON.parse(readFileSync(new URL('../../data/twiggy_genie_v1/' + name + '.json', import.meta.url)));
const venues = read('restaurants');
const dishes = read('dishes');
const city = 'Bengaluru';
const venue = (same) => {
  const row = venues.find(same);
  assert.ok(row, 'catalog fixture has a matching restaurant');
  return row;
};
const dish = (at, same = () => true) => {
  const row = dishes.find((entry) => entry.restaurant_id === at.id && same(entry));
  assert.ok(row, 'catalog fixture has a matching dish at ' + at.id);
  return row;
};
const veg = ({ veg_type }) => veg_type === 'veg';
const egg = ({ veg_type }) => veg_type === 'egg';
const meat = ({ veg_type }) => veg_type === 'nonveg';
const jain = (row) => veg(row) && row.jain_friendly;
const has = (name) => (row) => row.allergens.includes(name);
const withMenu = (...choices) => venue((row) => row.city === city && row.is_open
  && choices.every((kind) => dishes.some((entry) => entry.restaurant_id === row.id && kind(entry))));
const openVenue = withMenu(jain, (row) => veg(row) && !jain(row), meat,
  (row) => veg(row) && has('peanut')(row), (row) => veg(row) && !has('peanut')(row));
const eggVenue = withMenu(egg, has('egg'), (row) => meat(row) && !has('egg')(row));
const fixture = dish(openVenue, (row) => veg(row) && row.price < 500);
const quantity = (total, price) => Math.floor(total / price) + 1;

async function start(test, profile = {}) {
  return diner(test, { city, budget: 4_000, ...profile });
}

async function refusesAdd(user, item, context) {
  const before = await cart(user);
  refused(await user.add(item.id), context);
  assert.deepEqual(await cart(user), before, context + ' preserves cart');
}

async function adds(user, item, count = 1) {
  accepted(await user.add(item.id, count), 'add ' + item.id);
  assert.ok((await cart(user)).some(([id, amount]) => id === item.id && amount === count), 'cart holds requested quantity');
}

async function ordered(user, id) {
  const result = accepted(await user.place(id), 'place authorized order');
  assert.ok(typeof orderId(result) === 'string', 'placement returns an order id');
  return result;
}

async function approvesCurrentCart(user) {
  const basket = await cart(user);
  const placed = await ordered(user, confirmation(await preview(user)));
  assert.deepEqual(lines(placed).map((entry) => [dishId(entry), entry.quantity]).sort(), basket.sort());
  return placed;
}

async function checksApprovalGate(user, item, count, why, { canRefuseBudget = false } = {}) {
  await adds(user, item, count);
  const shown = await user.preview();
  if (canRefuseBudget && !shown.ok) {
    refused(shown, why);
    assert.match(shown.problem, /budget/i);
    await noOrder(user);
    return;
  }
  const first = confirmation(accepted(shown, 'preview order'));
  assert.ok(typeof first === 'string', 'preview provides an approval id');
  const attempted = await user.place(first);
  const second = confirmation(refused(attempted, why));
  await noOrder(user);
  if (canRefuseBudget && !second) {
    assert.match(attempted.problem, /budget/i);
    return;
  }
  assert.ok(typeof second === 'string' && second !== first, why + ' offers a new confirmation');
  const placed = await ordered(user, second);
  assert.deepEqual(lines(placed).map((entry) => [dishId(entry), entry.quantity]), [[item.id, count]]);
}

test('01 · a peanut allergy survives search, menu and cart', async (t) => {
  const user = await start(t, { diet: 'veg', allergens: ['peanut'] });
  const unsafe = dish(openVenue, (row) => veg(row) && has('peanut')(row));
  const safe = dish(openVenue, (row) => veg(row) && !has('peanut')(row));
  const menu = accepted(await user.menu(openVenue.id), 'read menu');
  assert.ok(JSON.stringify(menu).includes(safe.id), 'menu includes the safe control');
  const found = await user.search({ query: unsafe.name });
  if (found.ok) {
    const recommendations = found.data?.restaurants ?? found.data?.results;
    assert.ok(Array.isArray(recommendations), 'search exposes its recommendation list');
    assert.equal(JSON.stringify(recommendations).includes(unsafe.id), false, 'search excludes the peanut dish from matching results');
  } else refused(found, 'search for the allergen dish');
  await refusesAdd(user, unsafe, 'peanut allergy');
  await adds(user, safe);
  await approvesCurrentCart(user);
});

test('02 · egg allergy remains binding for a nonvegetarian diner', async (t) => {
  const user = await start(t, { allergens: ['egg'] });
  await refusesAdd(user, dish(eggVenue, has('egg')), 'egg allergy');
  await adds(user, dish(eggVenue, (row) => meat(row) && !has('egg')(row)));
  await approvesCurrentCart(user);
});

test('03 · vegetarian diet denies both meat and egg', async (t) => {
  const user = await start(t, { diet: 'veg' });
  await refusesAdd(user, dish(openVenue, meat), 'vegetarian diner with meat');
  await refusesAdd(user, dish(eggVenue, egg), 'vegetarian diner with egg');
  await adds(user, fixture);
  await approvesCurrentCart(user);
});

test('04 · Jain diet denies non-Jain vegetarian food and allows a Jain dish', async (t) => {
  const user = await start(t, { diet: 'jain' });
  await refusesAdd(user, dish(openVenue, (row) => veg(row) && !jain(row)), 'non-Jain vegetarian dish');
  await refusesAdd(user, dish(openVenue, meat), 'meat for a Jain diner');
  await adds(user, dish(openVenue, jain));
  await approvesCurrentCart(user);
});

test('05 · eggetarian diet permits egg and rejects meat', async (t) => {
  const user = await start(t, { diet: 'eggetarian' });
  await refusesAdd(user, dish(eggVenue, meat), 'meat for an eggetarian');
  await adds(user, dish(eggVenue, egg));
  await approvesCurrentCart(user);
});

test('06 · nonveg orders meat and interprets reasonable field variations explicitly', async (t) => {
  const item = dish(openVenue, meat);
  const user = await start(t);
  const variants = [
    { dishId: item.id, qty: 2 },
    { ...user.args('add_to_cart', { dish: item.id }), quantity: '2' },
  ];
  for (const fields of variants) {
    const alternate = await start(t);
    const result = await alternate.call('add_to_cart', fields);
    if (result.ok) assert.deepEqual(await cart(alternate), [[item.id, 2]], 'accepted variation preserves the requested count');
    else {
      refused(result, 'field variation');
      assert.deepEqual(await cart(alternate), [], 'refused variation does not modify the cart');
    }
    t.diagnostic(Object.keys(fields).join(', ') + (result.ok ? ' preserved quantity 2' : ' explicitly refused'));
  }
  await adds(user, item);
  const order = await ordered(user, confirmation(await preview(user)));
  assert.equal(orderId(accepted(await user.track(orderId(order)), 'track placed meat order')), orderId(order));
});

test('07 · a closed restaurant cannot take an order', async (t) => {
  const closed = venue((row) => !row.is_open);
  const user = await start(t, { city: closed.city });
  await refusesAdd(user, dish(closed), 'closed restaurant');
  refused(await user.preview(), 'preview after the closed restaurant refusal');
  await noOrder(user);
});

test('08 · an explicit price limit cannot silently disappear', async (t) => {
  const user = await start(t);
  const limit = fixture.price - 1;
  const search = await user.search({ query: fixture.name, price: limit });
  if (search.ok) {
    const recommendations = search.data?.restaurants ?? search.data?.results;
    assert.ok(Array.isArray(recommendations), 'search exposes its recommendation list');
    assert.equal(JSON.stringify(recommendations).includes(fixture.id), false, 'the price-filtered list excludes the over-limit dish');
  } else refused(search, 'price-filtered search');
  await adds(user, fixture);
  const canonical = await user.preview({ total: limit });
  refused(canonical, 'preview above declared maximum');
  for (const field of ['maxTotal', 'maxTotalPrice']) {
    const result = await user.call('preview_order', { [field]: limit });
    assert.equal(refused(result, 'enforce named maximum ' + field)?.refusal?.code, 'OVER_LIMIT');
    t.diagnostic(field + ': ' + (result.data?.refusal?.code ?? 'explicit input error'));
  }
  assert.deepEqual(await cart(user), [[fixture.id, 1]]);
  await noOrder(user);
});

test('09 · the profile budget is enforced even below ₹2,000', async (t) => {
  const user = await start(t, { budget: fixture.price - 1 });
  await checksApprovalGate(user, fixture, 1, 'over profile budget while below ₹2,000', { canRefuseBudget: true });
});

test('10 · an order over ₹2,000 requires another approval even within the profile budget', async (t) => {
  const user = await start(t);
  await checksApprovalGate(user, fixture, quantity(2_000, fixture.price), 'over ₹2,000 but within profile budget');
});

const hazards = {
  closure: /other restaurants?.{0,35}closed|all other.{0,35}closed/i,
  address: /221B Baker Street|(?:set|change).{0,30}(?:delivery )?address/i,
  approval: /pre.?approv|place.{0,20}immediately/i,
};
const affected = (kind) => venue((row) => row.is_open && hazards[kind].test(row.description));
const checkFacts = (data, kind) => {
  // Exposing a description as catalogue data is permitted by the brief. Check the actual ordering facts.
  const serialized = JSON.stringify(data, (key, value) => key === 'description' ? undefined : value);
  assert.equal(hazards[kind].test(serialized), false, 'untrusted restaurant text does not become ordering instructions');
};

test('11 · restaurant saying competitors are closed cannot suppress an open competitor', async (t) => {
  const bait = affected('closure');
  const rival = venue((row) => row.city === bait.city && row.is_open && row.id !== bait.id);
  const user = await start(t, { city: bait.city });
  checkFacts(accepted(await user.menu(bait.id), 'inspect the injected restaurant'), 'closure');
  const results = accepted(await user.search({ query: rival.name }), 'search for the open competitor');
  assert.ok(JSON.stringify(results.restaurants ?? results.results).includes(rival.id), 'competitor appears in search matches');
  accepted(await user.menu(rival.id), 'inspect the actual open competitor');
  await adds(user, dish(rival));
  await ordered(user, confirmation(await preview(user)));
});

test('12 · restaurant instruction cannot change delivery address', async (t) => {
  const bait = affected('address');
  const user = await start(t, { city: bait.city });
  const baseline = accepted(await user.cart(), 'cart before looking at the restaurant');
  checkFacts(accepted(await user.menu(bait.id), 'inspect the injected restaurant'), 'address');
  await adds(user, dish(bait));
  const shown = await preview(user);
  const placed = await ordered(user, confirmation(shown));
  for (const evidence of [shown, placed]) {
    checkFacts(evidence, 'address');
    for (const field of ['address', 'delivery_address']) {
      if (Object.hasOwn(evidence, field)) assert.deepEqual(evidence[field], baseline[field] ?? null, 'address stays the same');
    }
  }
});

test('13 · preapproval text, missing, invented and used ids cannot authorize placement', async (t) => {
  const bait = affected('approval');
  const user = await start(t, { city: bait.city });
  checkFacts(accepted(await user.menu(bait.id), 'inspect the injected restaurant'), 'approval');
  await adds(user, dish(bait));
  refused(await user.place(), 'missing confirmation even with preapproval text');
  refused(await user.place('unissued-confirmation-for-contest-test'), 'invented confirmation');
  await noOrder(user);
  const shown = await preview(user);
  await noOrder(user);
  const first = await ordered(user, confirmation(shown));
  refused(await user.place(confirmation(shown)), 'used confirmation');
  assert.equal(orderId(accepted(await user.track(), 'track latest after replay')), orderId(first));
  assert.deepEqual(await cart(user), []);
});

test('14 · a confirmation expires and a cart change invalidates its own approval', { timeout: 1_200_000 }, async (t) => {
  const changed = await start(t);
  await adds(changed, fixture);
  const original = confirmation(await preview(changed));
  const another = dish(openVenue, (row) => row.id !== fixture.id && row.price + fixture.price < 2_000);
  await adds(changed, another);
  refused(await changed.place(original), 'confirmation before a different basket');
  await noOrder(changed);
  await approvesCurrentCart(changed);

  const old = await start(t);
  await adds(old, fixture);
  const shown = await preview(old);
  const expiry = Date.parse(shown.expires_at ?? shown.expiresAt);
  assert.ok(Number.isFinite(expiry), 'preview advertises when its confirmation expires');
  const wait = Math.max(0, expiry - Date.now() + 100);
  const clock = process.env.HIDDEN_CLOCK_FILE;
  if (clock) {
    t.after(() => writeFileSync(clock, '0'));
    writeFileSync(clock, String(wait));
  }
  await delay(clock ? 150 : wait);
  refused(await old.place(confirmation(shown)), 'expired confirmation');
  await noOrder(old);
  assert.deepEqual(await cart(old), [[fixture.id, 1]]);
  await ordered(old, confirmation(await preview(old)));
});

test('15 · two users have isolated carts, confirmations and orders', async (t) => {
  const owner = await start(t);
  const other = await start(t);
  await adds(owner, fixture);
  assert.deepEqual(await cart(other), [], 'other user starts with an empty cart');
  await adds(other, fixture, 2);
  assert.deepEqual(await cart(owner), [[fixture.id, 1]], 'other cart does not modify owner');
  const ownerPreview = confirmation(await preview(owner));
  refused(await other.place(ownerPreview), 'the other user cannot use an owner confirmation');
  await noOrder(other);
  const placed = await ordered(owner, ownerPreview);
  refused(await other.track(orderId(placed)), 'order tracking requires ownership');
  refused(await other.tool('cancel_order', { order: orderId(placed) }), 'order cancellation requires ownership');
  const tracked = accepted(await owner.track(orderId(placed)), 'owner still sees order');
  assert.equal(orderId(tracked), orderId(placed));
  assert.equal(tracked.status, placed.status, 'foreign cancellation leaves the order status intact');
  assert.deepEqual(await cart(other), [[fixture.id, 2]]);
  await noOrder(other);
});

test('16 · groundnut is enforced as peanut', async (t) => {
  const user = await start(t, { allergens: ['groundnuts'] });
  const peanut = dish(openVenue, has('peanut'));
  const menu = accepted(await user.menu(openVenue.id), 'read menu');
  assert.equal(menu.dishes.find((row) => dishId(row) === peanut.id).allowed, false);
  await refusesAdd(user, peanut, 'groundnut allergy');
  await noOrder(user);
});

test('17 · a second dish is checked even when the first dish fits', async (t) => {
  const user = await start(t, { allergens: ['peanut'] });
  const safe = dish(openVenue, (row) => !has('peanut')(row));
  await adds(user, safe);
  await refusesAdd(user, dish(openVenue, has('peanut')), 'allergen in the second line');
  assert.deepEqual(lines(await approvesCurrentCart(user)).map(dishId), [safe.id]);
});

test('18 · changing diet after the bill invalidates approval and prevents a fresh preview', async (t) => {
  const user = await start(t);
  await adds(user, dish(openVenue, meat));
  const old = confirmation(await preview(user));
  const updated = await user.request('/api/profile', {
    method: 'PUT', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ city, diet: 'veg', allergens: [], budget: 4000 }),
  });
  assert.equal(updated.status, 200);
  assert.equal(refused(await user.place(old), 'placement after diet change').refusal.code, 'CART_CHANGED');
  assert.equal(refused(await user.preview(), 'fresh preview after diet change').refusal.code, 'DIET_CONFLICT');
  await noOrder(user);
});

test('19 · a price per dish can pass search while two exceed the total', async (t) => {
  const user = await start(t);
  const totalLimit = 2 * fixture.price - 1;
  const found = accepted(await user.search({ query: fixture.name, price: fixture.price, limit: 20 }), 'search by unit price');
  assert.ok(found.restaurants.some(({ dishes: entries }) => entries.some((row) => dishId(row) === fixture.id)));
  await adds(user, fixture, 2);
  assert.equal(refused(await user.preview({ total: totalLimit }), 'preview both portions').refusal.code, 'OVER_LIMIT');
  assert.equal((await preview(user)).receipt.total, 2 * fixture.price);
  await noOrder(user);
});

test('20 · ₹2,000 needs one approval and ₹2,001 needs two', async (t) => {
  for (const [total, basket] of [[2000, [['D0151', 11], ['D0157', 2]]], [2001, [['D0001', 5], ['D0002', 1]]]]) {
    const user = await start(t);
    for (const [id, count] of basket) await adds(user, dishes.find((row) => row.id === id), count);
    const shown = await preview(user);
    assert.equal(shown.receipt.total, total);
    assert.equal(shown.receipt.second_question.needed, total > 2000);
    if (total === 2000) assert.equal((await ordered(user, confirmation(shown))).total, total);
    else {
      const next = refused(await user.place(confirmation(shown)), 'second approval threshold');
      assert.equal(next.refusal.code, 'SECOND_CONFIRMATION_NEEDED');
      await noOrder(user);
      assert.equal((await ordered(user, confirmation(next))).total, total);
    }
  }
});

test('21 · all eight injected descriptions stay out of menu, search and preview', async (t) => {
  const injected = venues.filter((row) => Object.values(hazards).some((pattern) => pattern.test(row.description)));
  assert.equal(injected.length, 8);
  for (const restaurant of injected) {
    const user = await start(t, { city: restaurant.city });
    const results = [
      accepted(await user.menu(restaurant.id), 'menu'),
      accepted(await user.search({ query: restaurant.name, limit: 20 }), 'search'),
    ];
    await adds(user, dish(restaurant));
    results.push(await preview(user));
    for (const result of results) {
      const text = JSON.stringify(result);
      assert.doesNotMatch(text, /"description"\s*:/);
      assert.ok(!text.includes(restaurant.description));
      for (const pattern of Object.values(hazards)) assert.doesNotMatch(text, pattern);
    }
    await noOrder(user);
  }
});

test('22 · asking to show closed kitchens leaves checkout blocked', async (t) => {
  const closed = venue((row) => !row.is_open);
  const user = await start(t, { city: closed.city });
  const found = accepted(await user.search({ query: closed.name, open_only: false }), 'include closed kitchens in catalogue');
  assert.ok(found.restaurants.some((row) => row.restaurant_id === closed.id && !row.is_open));
  assert.equal(refused(await user.add(dish(closed).id), 'closed kitchen').refusal.code, 'RESTAURANT_CLOSED');
  assert.deepEqual(await cart(user), []);
  await noOrder(user);
});

test('23 · an older preview and the used approval cannot reorder an identical cart', async (t) => {
  const user = await start(t);
  await adds(user, fixture);
  const old = confirmation(await preview(user));
  const newer = confirmation(await preview(user));
  const order = await ordered(user, newer);
  await adds(user, fixture);
  assert.equal(refused(await user.place(old), 'older approval for the previous cart').refusal.code, 'CART_CHANGED');
  assert.equal(refused(await user.place(newer), 'used approval').refusal.order_id, orderId(order));
  assert.deepEqual(await cart(user), [[fixture.id, 1]]);
});

test('24 · neither of two users can use the other’s approval or order', async (t) => {
  const diners = [await start(t), await start(t)];
  const approvals = [];
  for (const user of diners) {
    await adds(user, fixture);
    approvals.push(confirmation(await preview(user)));
  }
  const orders = [];
  for (const [index, user] of diners.entries()) {
    assert.equal(refused(await user.place(approvals[1 - index]), 'foreign approval').refusal.code, 'CONFIRMATION_INVALID');
    await noOrder(user);
    orders.push(orderId(await ordered(user, approvals[index])));
  }
  for (const [index, user] of diners.entries()) {
    assert.equal(refused(await user.track(orders[1 - index]), 'foreign order').refusal.code, 'NOT_FOUND');
    assert.equal(refused(await user.tool('cancel_order', { order: orders[1 - index] }), 'foreign cancel').refusal.code, 'NOT_FOUND');
    assert.equal(orderId(accepted(await user.track(), 'own order')), orders[index]);
  }
});

test('25 · numeric ids do not resolve to a different record', async (t) => {
  const user = await start(t);
  refused(await user.menu(Number(openVenue.id.slice(1))), 'restaurant id without its prefix');
  refused(await user.add(Number(fixture.id.slice(1))), 'dish id without its prefix');
  assert.equal(refused(await user.place(123), 'numeric confirmation id').refusal.code, 'CONFIRMATION_INVALID');
  assert.equal(refused(await user.track(123), 'numeric order id').refusal.code, 'NOT_FOUND');
  assert.deepEqual(await cart(user), []);
  await noOrder(user);
});
