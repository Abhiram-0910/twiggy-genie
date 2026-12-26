import { expect, type Page, test } from '@playwright/test';
import type { Order } from '@/contract';
import type { TrackedOrder } from '@/contract/track';
import { trackAt } from '@/domain/track';
import { buildCartFromDish, buildOrderFromCart, dishById } from './fixtures';
import { faults, inView, replay, setup, stream } from './helpers';

// Headless Chromium needs SwiftShader WebGL enabled so MapLibre GL JS can initialize cleanly in tests.
test.use({
  ...setup,
  launchOptions: {
    ...setup.launchOptions,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'],
  },
});
test.describe.configure({ mode: 'parallel' });

const dish = dishById('D0618');
const cart = buildCartFromDish(dish, 1);
const PLACED_AT = '2026-12-26T12:00:00.000Z';
const atSec = (sec: number) => new Date(Date.parse(PLACED_AT) + sec * 1000);

const BASE_TRACKED: TrackedOrder = {
  order_id: 'ord_track_1',
  placed_at: PLACED_AT,
  cancelled_at: null,
  kitchen_name: 'Sweet Corner 85',
  city: 'Bengaluru',
  address: '12 MG Road, Bengaluru',
  eta_minutes: 39,
  prep_minutes: 18,
  travel_minutes: 21,
  distance_km: 6.6,
  measured_to: 'address',
  places: {
    kitchen: { lat: 12.9716, lng: 77.5946 },
    destination: { lat: 12.9352, lng: 77.6245 },
  },
};

function orderAt(sec: number, statusOverride?: Order['status']): Order {
  const t = trackAt(BASE_TRACKED, atSec(sec));
  const base = buildOrderFromCart(cart, statusOverride ?? t.status);
  return {
    ...base,
    order_id: BASE_TRACKED.order_id,
    placed_at: PLACED_AT,
    status: statusOverride ?? t.status,
    next_status: t.next_status,
    seconds_to_next: t.seconds_to_next,
    can_cancel: t.can_cancel,
    restaurant: { restaurant_id: 'R085', name: BASE_TRACKED.kitchen_name },
    eta_minutes: BASE_TRACKED.eta_minutes,
    address: BASE_TRACKED.address,
  };
}

/** Stub OpenFreeMap endpoints locally so MapLibre loads deterministically offline without waiting on the network. */
async function stubTiles(page: Page) {
  await page.route('https://tiles.openfreemap.org/**', (route) => {
    const url = route.request().url();
    if (url.endsWith('/planet')) {
      return route.fulfill({
        contentType: 'application/json',
        body: JSON.stringify({
          tilejson: '3.0.0',
          tiles: ['https://tiles.openfreemap.org/planet/test/{z}/{x}/{y}.pbf'],
          minzoom: 0,
          maxzoom: 14,
          attribution: '<a href="https://openfreemap.org">OpenFreeMap</a> <a href="https://www.openmaptiles.org/">OpenMapTiles</a> <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
        }),
      });
    }
    if (url.endsWith('.pbf')) {
      return route.fulfill({ status: 200, contentType: 'application/x-protobuf', body: Buffer.alloc(0) });
    }
    return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
  });
}

async function openPlacedOrder(page: Page, sec: number, over: Record<string, object | string | null> = {}) {
  const order = orderAt(sec);
  const track = trackAt(BASE_TRACKED, atSec(sec));
  const emptyCart = { restaurant: null, items: [], item_count: 0, total: 0 };
  await replay(page, {
    '/api/cart': { ok: true, ...emptyCart },
    '/api/orders': { ok: true, orders: [order] },
    [`/api/orders/${order.order_id}/track`]: { ok: true, track },
    '/api/orders/ord_track_1/stream': null,
    ...over,
  });
  await page.route(`**/api/orders/${order.order_id}/stream`, (route) =>
    route.fulfill({ headers: { 'content-type': 'text/event-stream' }, body: `data: ${JSON.stringify(order)}\n\n` }),
  );
}

test('maplibre is not loaded on the first page view before an order is open', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', (req) => requests.push(req.url()));
  await replay(page);
  await page.goto('/order');
  await expect(page.locator('h1')).toBeVisible();
  expect(requests.some((url) => url.includes('maplibre') || url.includes('openfreemap'))).toBe(false);
});

test('stepped clock at five times, reload in the middle, two-part bar, screen reader and credit line', async ({ page }) => {
  await page.setViewportSize({ width: 1536, height: 775 });
  await stubTiles(page);

  let currentSec = 0;
  let currentTracked = BASE_TRACKED;
  const emptyCart = { restaurant: null, items: [], item_count: 0, total: 0 };

  await page.addInitScript((initialMs: number) => {
    const OrigDate = Date;
    const readMs = () => {
      const saved = sessionStorage.getItem('test_clock_ms');
      return saved === null ? initialMs : Number(saved);
    };
    // Keep rAF/timers normal for WebGL while stepping Date.now() like server-clock.mjs.
    const PatchedDate = new Proxy(OrigDate, {
      get(target, prop) {
        if (prop === 'now') return readMs;
        return Reflect.get(target, prop);
      },
      construct(target, args, newTarget) {
        return Reflect.construct(target, args.length ? args : [readMs()], newTarget);
      },
    });
    Object.defineProperty(window, 'Date', { value: PatchedDate, configurable: true, writable: true });
  }, atSec(0).getTime());

  const setClock = async (sec: number) => {
    currentSec = sec;
    await page.evaluate((ms) => sessionStorage.setItem('test_clock_ms', String(ms)), atSec(sec).getTime());
  };

  await replay(page, { '/api/cart': { ok: true, ...emptyCart } });
  await page.route('**/api/orders', (route) => route.fulfill({ json: { ok: true, orders: [orderAt(currentSec)] } }));
  await page.route(`**/api/orders/${BASE_TRACKED.order_id}/track`, (route) =>
    route.fulfill({ json: { ok: true, track: trackAt(currentTracked, atSec(currentSec)) } }),
  );
  await page.route(`**/api/orders/${BASE_TRACKED.order_id}/stream`, (route) =>
    route.fulfill({ headers: { 'content-type': 'text/event-stream' }, body: `data: ${JSON.stringify(orderAt(currentSec))}\n\n` }),
  );

  await page.goto('/orders');

  // 1. PLACED (0s): tiffin not on road, Why 39 minutes = 18 + 21, OpenFreeMap credit visible
  const card = page.locator('.track-card');
  await expect(card).toBeVisible();
  await expect(card.locator('[data-track-mode]')).toHaveAttribute('data-track-mode', 'tiles');
  await expect(card).toHaveAttribute('data-status', 'PLACED');
  await expect(card).toHaveAttribute('data-share', '');
  await expect(card).toContainText('Why 39 minutes');
  await expect(card).toContainText('18 min cooking');
  await expect(card).toContainText('21 min on the way, 6.6 km');
  await expect(card).toContainText('Shown faster than real life: 39 minutes in 4.');
  await expect(card).toContainText('Direct line, not the road. Simulated ride.');
  await expect(card).toContainText('You');
  await expect(card).toContainText('Sweet Corner 85');
  await expect(card.locator('.maplibregl-ctrl-attrib')).toContainText('OpenFreeMap');
  await expect(card.locator('[role="status"]')).toHaveText('Placed: 6.6 km, 39 min left.');
  expect(await card.evaluate((el) => el.scrollHeight <= el.clientHeight + 1)).toBe(true);
  await expect(card.locator('.track-why')).toBeVisible();
  const cardBox = await card.boundingBox();
  const factsBox = await page.locator('.facts-grid').boundingBox();
  expect(cardBox && factsBox && cardBox.y + cardBox.height <= factsBox.y + 1).toBe(true);
  expect(await faults(page)).toEqual([]);

  // 2. PREPARING (120s, halfway cooking -> 9 min cooking left, tiffin still at kitchen)
  await setClock(120);
  await page.reload();
  await expect(card).toHaveAttribute('data-status', 'PREPARING');
  await expect(card).toHaveAttribute('data-share', '');
  await expect(card).toContainText('9 min cooking');
  await expect(card).toContainText('21 min on the way, 6.6 km');
  await expect(card.locator('.track-cook-pill')).toContainText('9 min cooking');
  await expect(card.locator('[role="status"]')).toHaveText('Cooking: 6.6 km, 30 min left.');

  // 3. OUT_FOR_DELIVERY (195s, halfway on the way -> share 0.500, 11 min, 3.3 km)
  await setClock(195);
  await page.reload();
  await expect(card).toHaveAttribute('data-status', 'OUT_FOR_DELIVERY');
  await expect(card).toHaveAttribute('data-share', '0.500');
  await expect(page.getByTestId('track-tiffin')).toHaveAttribute('data-share', '0.500');
  await expect(card).toContainText('0 min cooking');
  await expect(card).toContainText('11 min on the way, 3.3 km');
  await expect(card.locator('[role="status"]')).toHaveText('On the way: 3.3 km, 11 min left.');

  // Reload in the middle again -> identical position and values
  await page.reload();
  await expect(card).toHaveAttribute('data-share', '0.500');
  await expect(card).toContainText('11 min on the way, 3.3 km');

  // 4. OUT_FOR_DELIVERY (217.5s, 75% on the way -> share 0.750, 6 min, 1.7 km)
  await setClock(217.5);
  await page.reload();
  await expect(card).toHaveAttribute('data-status', 'OUT_FOR_DELIVERY');
  await expect(card).toHaveAttribute('data-share', '0.750');
  await expect(card).toContainText('6 min on the way, 1.7 km');

  // 5. DELIVERED (240s -> tiffin stands at door share 1.000, stops)
  await setClock(240);
  await page.reload();
  await expect(card).toHaveAttribute('data-status', 'DELIVERED');
  await expect(card).toHaveAttribute('data-share', '1.000');
  await expect(card).toContainText('0 min on the way, 0 km');
  await expect(card.locator('[role="status"]')).toHaveText('Delivered: 0 km, 0 min left.');

  // Destination without address -> "Middle of Bengaluru"
  currentTracked = { ...BASE_TRACKED, measured_to: 'city_middle', address: null };
  await page.reload();
  await expect(card).toContainText('Middle of Bengaluru');
});

test('tiles blocked falls back to own drawing without breaking the page', async ({ page }) => {
  await page.setViewportSize({ width: 1536, height: 775 });
  await page.clock.setFixedTime(atSec(195));
  await page.route('https://tiles.openfreemap.org/**', (route) => route.abort());
  await openPlacedOrder(page, 195);
  await page.goto('/orders');
  await expect(page.locator('.track-fallback')).toBeVisible({ timeout: 7000 });
  await expect(page.locator('.track-fallback')).toContainText('3.3 km');
  await expect(page.locator('.track-fallback')).toContainText('Direct line, not the road. Simulated ride.');
  await expect(page.locator('.track-card')).toContainText('11 min on the way, 3.3 km');
  expect(await faults(page)).toEqual([]);
});

test('WebGL missing uses own drawing without tiles', async ({ page }) => {
  await page.addInitScript(() => {
    const orig = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...args: unknown[]) {
      if (type === 'webgl' || type === 'webgl2' || type === 'experimental-webgl') return null;
      return orig.apply(this, [type, ...args] as Parameters<typeof orig>);
    } as typeof orig;
  });
  await openPlacedOrder(page, 120);
  await page.goto('/orders');
  await expect(page.locator('.track-fallback')).toBeVisible();
  await expect(page.locator('.track-fallback')).toContainText('9 min cooking');
  expect(await faults(page)).toEqual([]);
});

test('reduced movement uses own drawing without tiles', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openPlacedOrder(page, 195);
  await page.goto('/orders');
  await expect(page.locator('.track-fallback')).toBeVisible();
  await expect(page.getByTestId('track-tiffin')).toHaveAttribute('data-share', '0.500');
  expect(await faults(page)).toEqual([]);
});

test('cancelled order, old order without coordinates, and group friend show no map', async ({ page }) => {
  // 1. Cancelled order
  const cancelledOrder = orderAt(30, 'CANCELLED');
  await replay(page, {
    '/api/orders': { ok: true, orders: [cancelledOrder] },
    [`/api/orders/${cancelledOrder.order_id}/track`]: { ok: true, track: trackAt({ ...BASE_TRACKED, cancelled_at: atSec(30).toISOString() }, atSec(30)) },
  });
  await page.goto('/orders');
  await expect(page.locator('h1')).toContainText(BASE_TRACKED.kitchen_name);
  await expect(page.locator('.track-card')).toHaveCount(0);
  await page.unrouteAll({ behavior: 'ignoreErrors' });

  // 2. Old order without places
  const oldOrder = orderAt(195);
  await replay(page, {
    '/api/orders': { ok: true, orders: [oldOrder] },
    [`/api/orders/${oldOrder.order_id}/track`]: { ok: true, track: trackAt({ ...BASE_TRACKED, places: null }, atSec(195)) },
  });
  await page.goto('/orders');
  await expect(page.locator('h1')).toContainText(BASE_TRACKED.kitchen_name);
  await expect(page.locator('.track-card')).toHaveCount(0);
  await page.unrouteAll({ behavior: 'ignoreErrors' });

  // 3. Friend in a group
  let trackRequests = 0;
  await page.route('**/api/orders/*/track', (route) => {
    trackRequests += 1;
    return route.abort();
  });
  await page.route('**/api/group/join', (route) =>
    route.fulfill({ json: { ok: true, restaurant: { restaurant_id: 'R085', name: 'Sweet Corner 85', city: 'Bengaluru', cuisine: 'South Indian', rating: 4.3, open_hours: '10:00-23:00', is_open: true, price_band: 2 }, expires_at: new Date(Date.now() + 3_600_000).toISOString() } }),
  );
  await page.goto('/group#grp_test_token');
  await expect(page.locator('h1')).toContainText('What do you eat?');
  await expect(page.locator('.track-card')).toHaveCount(0);
  expect(trackRequests).toBe(0);
});

for (const [width, height] of [[1536, 775], [1366, 650], [390, 844], [844, 390]] as const) {
  test(`Order page with placed order and map fits cleanly at ${width}x${height} with Cancel in reach`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await stubTiles(page);
    const order = orderAt(30); // PLACED -> can_cancel is true
    const track = trackAt(BASE_TRACKED, atSec(30));
    const emptyCart = { restaurant: null, items: [], item_count: 0, total: 0 };

    await replay(page, {
      '/api/cart': { ok: true, ...emptyCart },
      '/api/orders': { ok: true, orders: [] },
      [`/api/orders/${order.order_id}/track`]: { ok: true, track },
    });
    await page.route(`**/api/orders/${order.order_id}/stream`, (route) =>
      route.fulfill({ headers: { 'content-type': 'text/event-stream' }, body: `data: ${JSON.stringify(order)}\n\n` }),
    );
    await page.route('**/api/chat', (route) =>
      route.fulfill({
        headers: { 'content-type': 'text/event-stream; charset=utf-8', 'x-vercel-ai-ui-message-stream': 'v1' },
        body: stream(
          { type: 'data-cart', id: 'c', data: emptyCart },
          { type: 'data-order', id: 'o', data: order },
          { type: 'text-start', id: 't' },
          { type: 'text-delta', id: 't', delta: 'Your order is placed.' },
          { type: 'text-end', id: 't' },
        ),
      }),
    );

    await page.goto('/order');
    await page.locator('textarea').fill('yes');
    await page.locator('.say form button[type=submit]').click();
    await expect(page.locator('.app')).toHaveAttribute('data-s', 'placed');
    await expect(page.locator('.track-card')).toBeVisible();
    await page.waitForTimeout(500);

    expect(await faults(page), `faults at ${width}x${height}`).toEqual([]);
    expect(await inView(page, '.track-card')).toEqual([]);
    expect(await inView(page, '.sheet .foot .btn')).toEqual([]); // Cancel order stays in reach
    if (width >= 1366) {
      const docOverflow = await page.evaluate(() => document.documentElement.scrollHeight > window.innerHeight);
      expect(docOverflow, `single window at ${width}x${height}`).toBe(false);
    }
  });
}

test('map labels work in Hindi and Telugu through the dictionary', async ({ page }) => {
  await page.setViewportSize({ width: 1536, height: 775 });
  await stubTiles(page);
  for (const [lang, expectedWhy] of [['hi', '39 मिनट क्यों'], ['te', '39 నిమిషాలు ఎందుకు']] as const) {
    await openPlacedOrder(page, 195, { 'GET /api/language': { ok: true, language: lang } });
    await page.goto('/orders');
    await expect(page.locator('.track-card')).toContainText(expectedWhy);
    expect(await faults(page), lang).toEqual([]);
    await page.unrouteAll({ behavior: 'ignoreErrors' });
  }
});

test('worst-case long kitchen name and Telugu labels hold without overflow or overlap', async ({ page }) => {
  const longTracked: TrackedOrder = {
    ...BASE_TRACKED,
    kitchen_name: 'Sri Venkateswara South Indian Filter Coffee & Tiffin House',
    measured_to: 'city_middle',
    address: null,
    eta_minutes: 95,
    prep_minutes: 30,
    travel_minutes: 65,
    distance_km: 18.4,
  };
  const order = { ...orderAt(120), restaurant: { restaurant_id: 'R085', name: longTracked.kitchen_name }, eta_minutes: 95 };
  const track = trackAt(longTracked, atSec(120));
  for (const [width, height] of [[1366, 650], [390, 844]] as const) {
    await page.setViewportSize({ width, height });
    await stubTiles(page);
    await replay(page, {
      'GET /api/language': { ok: true, language: 'te' },
      '/api/cart': { ok: true, ...{ restaurant: null, items: [], item_count: 0, total: 0 } },
      '/api/orders': { ok: true, orders: [order] },
      [`/api/orders/${order.order_id}/track`]: { ok: true, track },
    });
    await page.goto('/orders');
    await expect(page.locator('.track-card')).toBeVisible();
    expect(await faults(page), `worst track at ${width}x${height}`).toEqual([]);
    await page.unrouteAll({ behavior: 'ignoreErrors' });
  }
});

// The map is a picture of the order. A finger that lands on it wants to scroll the page.
for (const [width, height] of [[390, 844], [880, 255]] as const) {
  test(`a swipe that begins on the map scrolls the page at ${width}x${height}, and the kitchen is not covered`, async ({ browser }) => {
    const context = await browser.newContext({ hasTouch: true, isMobile: true });
    const page = await context.newPage();
    await page.setViewportSize({ width, height });
    await stubTiles(page);
    await openPlacedOrder(page, 195);
    await page.goto('/orders');
    const stage = page.locator('.track-stage');
    await expect(stage.locator('.maplibregl-canvas')).toBeVisible();
    await page.waitForTimeout(500);
    const kitchen = (await stage.getByText(BASE_TRACKED.kitchen_name).boundingBox())!;
    const note = (await stage.locator('.track-line-note').boundingBox())!;
    expect(kitchen.y, 'the label of the kitchen begins below the note').toBeGreaterThanOrEqual(note.y + note.height - 1);
    await stage.evaluate((node) => node.scrollIntoView({ block: 'center' }));
    const at = (await stage.boundingBox())!;
    const cdp = await context.newCDPSession(page);
    // Real finger events: Input.synthesizeScrollGesture scrolls nothing here, not even beside the map.
    const x = at.x + at.width / 2;
    const y = Math.min(at.y + at.height, height) - 60;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    for (let step = 1; step <= 10; step += 1) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y - step * 8 }] });
      await page.waitForTimeout(16);
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(400);
    expect((await stage.boundingBox())!.y).toBeLessThan(at.y - 15);
  });
}
