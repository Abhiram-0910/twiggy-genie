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
