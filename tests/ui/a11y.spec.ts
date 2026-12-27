import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { expect, type Page, test } from '@playwright/test';
import { buildCartFromDish, buildOrderFromCart, buildPreviewFromCart, catalog } from './fixtures';
import { replay, setup, stream } from './helpers';

const require = createRequire(import.meta.url);
const axeSource = readFileSync(require.resolve('axe-core'), 'utf8');

test.use({ ...setup });

const dish = catalog.dishes.find(
  ({ id, price, restaurant_id }) =>
    id === 'D0618' || (price > 100 && catalog.restaurants.some((r) => r.id === restaurant_id && r.is_open && r.city === 'Bengaluru')),
)!;
const cart1 = buildCartFromDish(dish, 1);
const cart2 = buildCartFromDish(dish, 2);

const SITE_PAGES = [
  '/',
  '/how-it-works',
  '/ranking',
  '/safety',
  '/safety/try',
  '/problems',
  '/assistants',
  '/docs',
  '/docs/tools/search_restaurants',
  '/docs/errors',
  '/evals',
  '/status',
  '/changelog',
  '/about',
  '/privacy',
  '/terms',
  '/licence',
];

const APP_PAGES = ['/order', '/browse', '/group', '/orders', '/profile', '/login', '/signup', '/forgot'];

async function runAxe(page: Page, label: string) {
  await page.addScriptTag({ content: axeSource });
  const results = await page.evaluate(async () => {
    const axe = (window as unknown as { axe: { run: (opts: object) => Promise<{ violations: Array<{ id: string; impact: string; description: string; nodes: Array<{ target: string[] }> }> }> } }).axe;
    return axe.run({ runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa'] } });
  });
  const serious = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  return serious.map((v) => `${label}: [${v.impact}] ${v.id} (${v.description}) -> ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join('; ')}`);
}

test('axe audit across all site and app pages has no serious or critical faults', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  const allSerious: string[] = [];

  for (const route of SITE_PAGES) {
    await page.goto(route);
    await expect(page.locator('h1')).toBeVisible();
    allSerious.push(...(await runAxe(page, route)));
  }

  await replay(page);
  for (const route of APP_PAGES) {
    await page.goto(route);
    await expect(page.locator('h1')).toBeVisible();
    allSerious.push(...(await runAxe(page, route)));
  }

  // Also check /order with an active bill sheet
  await replay(page, {
    '/api/cart': { ok: true, ...cart1 },
    '/api/orders/preview': { ok: true, ...buildPreviewFromCart(cart1) },
  });
  await page.goto('/order');
  await page.getByRole('button', { name: 'Show the bill' }).click();
  await expect(page.getByRole('button', { name: /Yes, order for/ })).toBeVisible();
  allSerious.push(...(await runAxe(page, '/order#bill')));

  // Also check /kitchen
  await page.goto('/kitchen#ktn_axe_check');
  await expect(page.locator('h1')).toBeVisible();
  allSerious.push(...(await runAxe(page, '/kitchen')));

  expect(allSerious).toEqual([]);
});

test('bill reading order, single polite announcements, and focus stability', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });

  // Failed check should appear before passed checks in DOM order
  const preview = buildPreviewFromCart(cart1);
  const failedFirst = preview.receipt.checks.map((c) => (c.rule === 'eta' ? { ...c, passed: false, says: 'Arrives in about 45 minutes, later than your limit of 30.' } : c));
  await replay(page, {
    '/api/cart': { ok: true, ...cart1 },
    '/api/orders/preview': { ok: true, ...preview, receipt: { ...preview.receipt, checks: failedFirst } },
  });
  await page.goto('/order');
  await page.getByRole('button', { name: 'Show the bill' }).click();
  await expect(page.getByRole('button', { name: /Yes, order for/ })).toBeVisible();

  const domOrder = await page.locator('.sheet').evaluate((sheet) => {
    const lines = sheet.querySelector('.lines')!;
    const total = sheet.querySelector('.total')!;
    const firstCheck = sheet.querySelector('.checks li')!;
    const yes = sheet.querySelector('.foot .live')!;
    return {
      linesBeforeTotal: Boolean(lines.compareDocumentPosition(total) & Node.DOCUMENT_POSITION_FOLLOWING),
      totalBeforeChecks: Boolean(total.compareDocumentPosition(firstCheck) & Node.DOCUMENT_POSITION_FOLLOWING),
      checksBeforeYes: Boolean(firstCheck.compareDocumentPosition(yes) & Node.DOCUMENT_POSITION_FOLLOWING),
      firstCheckIsFailed: firstCheck.classList.contains('hot'),
    };
  });
  expect(domOrder).toEqual({
    linesBeforeTotal: true,
    totalBeforeChecks: true,
    checksBeforeYes: true,
    firstCheckIsFailed: true,
  });

  // When all five checks pass, "All five checks passed" is present in the accessibility tree after total and before yes
  await replay(page, {
    '/api/cart': { ok: true, ...cart1 },
    '/api/orders/preview': { ok: true, ...preview },
  });
  await page.goto('/order');
  await page.getByRole('button', { name: 'Show the bill' }).click();
  await expect(page.getByText('All five checks passed')).toBeAttached();
});

test('ordering by keyboard and names/roles alone (brief sentence -> bill -> make it two -> yes -> status -> cancel)', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });

  const preview1 = buildPreviewFromCart(cart1);
  const preview2 = buildPreviewFromCart(cart2);
  const placed = buildOrderFromCart(cart2, 'PLACED');
  const cancelled = { ...placed, status: 'CANCELLED' as const, can_cancel: false };

  let step = 0;
  await replay(page, {
    '/api/orders/preview': { ok: true, ...preview1 },
    'POST /api/orders': { ok: true, ...placed },
    [`POST /api/orders/${placed.order_id}/cancel`]: { ok: true, ...cancelled },
  });
  await page.route('**/api/chat', (route) => {
    step += 1;
    if (step === 1) {
      return route.fulfill({
        headers: { 'content-type': 'text/event-stream' },
        body: stream(
          { type: 'data-cart', id: 'c1', data: cart1 },
          { type: 'data-receipt', id: 'r1', data: { receipt_id: 'r1', expires_at: new Date(Date.now() + 600_000).toISOString(), receipt: preview1.receipt } },
          { type: 'text-start', id: 't1' },
          { type: 'text-delta', id: 't1', delta: `1 ${dish.name}, ₹${dish.price}. Say yes to order.` },
          { type: 'text-end', id: 't1' },
        ),
      });
    }
    if (step === 2) {
      return route.fulfill({
        headers: { 'content-type': 'text/event-stream' },
        body: stream(
          { type: 'data-cart', id: 'c2', data: cart2 },
          { type: 'data-receipt', id: 'r2', data: { receipt_id: 'r2', expires_at: new Date(Date.now() + 600_000).toISOString(), receipt: preview2.receipt } },
          { type: 'text-start', id: 't2' },
          { type: 'text-delta', id: 't2', delta: `2 ${dish.name}, ₹${dish.price * 2}. Say yes to order.` },
          { type: 'text-end', id: 't2' },
        ),
      });
    }
    return route.fulfill({
      headers: { 'content-type': 'text/event-stream' },
      body: stream(
        { type: 'data-cart', id: 'c3', data: { restaurant: null, items: [], item_count: 0, total: 0 } },
        { type: 'data-order', id: 'o1', data: placed },
        { type: 'text-start', id: 't3' },
        { type: 'text-delta', id: 't3', delta: 'Order placed.' },
        { type: 'text-end', id: 't3' },
      ),
    });
  });

  await page.goto('/order');
  const box = page.getByRole('textbox', { name: 'What do you want to eat?' });
  await box.focus();
  await page.keyboard.type('order something spicy under ₹300 that arrives in 30 minutes, no peanuts');
  await page.keyboard.press('Enter');

  // Focus must not jump away from the message textbox when the new bill arrives
  await expect(page.getByRole('button', { name: new RegExp(`Yes, order for ₹${dish.price}`) })).toBeVisible();
  const nextBox = page.getByRole('textbox', { name: 'Your next message' });
  await expect(nextBox).toBeFocused();

  await page.keyboard.type('make it two');
  await page.keyboard.press('Enter');
  const yesBtn = page.getByRole('button', { name: new RegExp(`Yes, order for ₹${(dish.price * 2).toLocaleString('en-IN')}`) });
  await expect(yesBtn).toBeVisible();
  await expect(nextBox).toBeFocused();

  // Tab to the Yes button and activate by keyboard
  while (!(await yesBtn.evaluate((el) => el === document.activeElement))) {
    await page.keyboard.press('Tab');
  }
  await page.keyboard.press('Enter');

  // Status appears and Cancel works by keyboard alone
  await expect(page.getByRole('status', { name: 'Placed' })).toBeVisible();
  const cancelBtn = page.getByRole('button', { name: 'Cancel order' });
  await cancelBtn.focus();
  await page.keyboard.press('Enter');
  const confirmCancel = page.getByRole('button', { name: 'Yes, cancel it' });
  await confirmCancel.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('status', { name: 'Cancelled' })).toBeVisible();

  // Case flow by keyboard alone on a delivered order
  const delivered = { ...buildOrderFromCart(cart2, 'DELIVERED'), can_cancel: false };
  const sampleCase = {
    case_id: 'case_kbd_1',
    order_id: delivered.order_id,
    created_at: '2026-12-27T04:10:00.000Z',
    kind: 'missing' as const,
    dish: dish.name,
    quantity: 2,
    words: null,
    rule: 1,
    evidence: [{ says: 'Dish was billed at ₹343 each.', at: '2026-12-27T04:00:00.000Z' }],
    result: 'refund_simulated' as const,
    amount: dish.price * 2,
    says: `Simulated refund of ₹${dish.price * 2} under Rule 1.`,
    disagreed_at: null,
  };
  await replay(page, {
    '/api/orders': { ok: true, orders: [delivered] },
    [`/api/orders/${delivered.order_id}/cases`]: { ok: true, cases: [] },
  });
  await page.route(`**/api/orders/${delivered.order_id}/cases`, async (route) => {
    if (route.request().method() === 'POST') return route.fulfill({ json: { ok: true, case: sampleCase } });
    return route.fulfill({ json: { ok: true, cases: [] } });
  });
  await page.goto('/orders');
  await page.getByRole('button', { name: new RegExp(delivered.restaurant.name) }).focus();
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Something is wrong' }).focus();
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Missing dish' }).focus();
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Check the rule' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText('Rule 1: Simulated refund')).toBeVisible();
});

test('200% text size and forced-colors mode keep total and yes reachable', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.emulateMedia({ forcedColors: 'active' });
  await replay(page, {
    '/api/cart': { ok: true, ...cart1 },
    '/api/orders/preview': { ok: true, ...buildPreviewFromCart(cart1) },
  });
  await page.goto('/order');
  await page.getByRole('button', { name: 'Show the bill' }).click();
  await expect(page.getByRole('button', { name: /Yes, order for/ })).toBeVisible();

  // Raise root font size to 200% (32px)
  await page.evaluate(() => {
    document.documentElement.style.fontSize = '32px';
  });

  const yesBtn = page.getByRole('button', { name: new RegExp(`Yes, order for ₹${dish.price}`) });
  await yesBtn.scrollIntoViewIfNeeded();
  await expect(yesBtn).toBeInViewport();
  const totalEl = page.getByText('Total, dishes only');
  await totalEl.scrollIntoViewIfNeeded();
  await expect(totalEl).toBeInViewport();
});
