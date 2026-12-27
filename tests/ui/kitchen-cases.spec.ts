import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { expect, test } from '@playwright/test';
import type { Case, KitchenTicket, PromisedOrder } from '../../src/contract';
import { buildCartFromDish, buildOrderFromCart, buildPreviewFromCart, catalog } from './fixtures';
import { inView, replay, setup } from './helpers';

const require = createRequire(import.meta.url);
const axeSource = readFileSync(require.resolve('axe-core'), 'utf8');

test.use({ ...setup });

const dish = catalog.dishes.find(({ price, restaurant_id }) => price > 100 && catalog.restaurants.some(({ id, is_open, city }) => id === restaurant_id && is_open && city === 'Bengaluru'))!;
const cart = buildCartFromDish(dish, 1);

test('Ask the kitchen on cart/bill: presets, custom 80 chars, allergy redirects to rules, 8 dishes x 3 requests fits all viewports', async ({ page }) => {
  let currentCart = { ...cart };
  await replay(page, {
    '/api/cart': { ok: true, ...currentCart },
    '/api/orders/preview': { ok: true, ...buildPreviewFromCart(currentCart) },
  });

  await page.route('**/api/cart', async (route) => {
    if (route.request().method() === 'PATCH') {
      const body = route.request().postDataJSON() as { dish_id: string; quantity: number; kitchen_requests?: string[] };
      currentCart = {
        ...currentCart,
        items: currentCart.items.map((item) =>
          item.dish_id === body.dish_id
            ? {
                ...item,
                kitchen_requests: (body.kitchen_requests ?? []).map((text, idx) => ({
                  id: `req_${idx}`,
                  kind: 'other' as const,
                  text,
                })),
              }
            : item,
        ),
      };
    }
    return route.fulfill({ json: { ok: true, ...currentCart } });
  });

  await page.setViewportSize({ width: 1366, height: 650 });
  await page.goto('/order');
  await page.getByRole('button', { name: `Ask the kitchen for ${dish.name}` }).click();
  await page.getByRole('button', { name: 'No onion' }).click();
  await page.getByPlaceholder('Own words (80 characters max)').fill('Extra crispy roast please');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByText('Extra crispy roast please').first()).toBeVisible();

  // Writing an allergy opens the rules dialog and warns
  await page.getByPlaceholder('Own words (80 characters max)').fill('peanut allergy');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByText('An allergy belongs to your food rules, not a kitchen request. Your rules are open.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save my rules' })).toBeVisible();
  await page.getByRole('button', { name: 'Close' }).click();

  // Eight dishes with three requests each on a bill: total, checks, and yes stay in view
  const r1Dishes = catalog.dishes.filter((d) => d.restaurant_id === dish.restaurant_id).slice(0, 8);
  const eightCart = {
    ...buildCartFromDish(r1Dishes[0]!, 1),
    items: r1Dishes.map((d) => ({
      ...buildCartFromDish(d, 1).items[0]!,
      kitchen_requests: [
        { id: `${d.id}_1`, kind: 'leave_out' as const, text: 'No onion' },
        { id: `${d.id}_2`, kind: 'less' as const, text: 'Less oil' },
        { id: `${d.id}_3`, kind: 'separate' as const, text: 'Gravy separate' },
      ],
    })),
    item_count: 8,
    total: r1Dishes.reduce((sum, d) => sum + d.price, 0),
  };
  await replay(page, {
    '/api/cart': { ok: true, ...eightCart },
    '/api/orders/preview': { ok: true, ...buildPreviewFromCart(eightCart) },
  });
  await page.goto('/order');
  await page.getByRole('button', { name: 'Show the bill' }).click();
  await expect(page.locator('.sheet .foot .live.ready')).toBeVisible();

  for (const [width, height] of [[1536, 775], [1366, 650], [390, 844], [880, 255]] as const) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(300);
    const totalSel = height < 340 ? '.low-total' : '.total';
    const checksSel = height < 340 ? '.low-checks-btn' : '.checks li';
    expect(await inView(page, totalSel), `total in view at ${width}x${height}`).toEqual([]);
    expect(await inView(page, checksSel), `checks in view at ${width}x${height}`).toEqual([]);
    expect(await inView(page, '.sheet .foot .live'), `yes in view at ${width}x${height}`).toEqual([]);
  }
});

test('/kitchen ticket screen works on laptop and phone, answers requests, and passes axe', async ({ page }) => {
  let ticket: KitchenTicket = {
    restaurant_name: 'Chaat Hub 1',
    status: 'ACCEPTED',
    placed_at: '2026-12-27T04:00:00.000Z',
    as_of: '2026-12-27T04:00:10.000Z',
    waiting_for: 'kitchen',
    waiting_until: '2026-12-27T04:00:40.000Z',
    items: [
      {
        dish: dish.name,
        quantity: 2,
        kitchen_requests: [
          { id: 'req_1', kind: 'leave_out', text: 'No onion', answer: 'waiting', answered_by: null, answered_at: null },
          { id: 'req_2', kind: 'less', text: 'Less oil', answer: 'waiting', answered_by: null, answered_at: null },
        ],
      },
    ],
  };

  let seenAuth = '';
  await page.route('**/api/kitchen', async (route) => {
    seenAuth = route.request().headers().authorization ?? '';
    if (route.request().method() === 'POST') {
      const body = route.request().postDataJSON() as { request_id: string; answer: 'can_do' | 'cannot' };
      ticket = {
        ...ticket,
        waiting_for: body.answer === 'cannot' ? 'you' : ticket.waiting_for,
        items: ticket.items.map((item) => ({
          ...item,
          kitchen_requests: item.kitchen_requests.map((r) =>
            r.id === body.request_id
              ? { ...r, answer: body.answer, answered_by: 'kitchen_screen', answered_at: '2026-12-27T04:00:15.000Z' }
              : r,
          ),
        })),
      };
    }
    return route.fulfill({ json: { ok: true, ticket } });
  });

  for (const [width, height] of [[1536, 775], [390, 844]] as const) {
    await page.setViewportSize({ width, height });
    await page.goto('/kitchen#ktn_secret_123');
    await expect(page.getByText('Demo: you are playing the kitchen of this one order.')).toBeVisible();
    await expect(page.locator('h1')).toContainText('Chaat Hub 1');
    await expect.poll(() => seenAuth).toBe('Kitchen ktn_secret_123');

    await page.addScriptTag({ content: axeSource });
    const violations = await page.evaluate(async () => {
      const axe = (window as unknown as { axe: { run: (opts: object) => Promise<{ violations: Array<{ impact: string; id: string }> }> } }).axe;
      const res = await axe.run({ runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa'] } });
      return res.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    });
    expect(violations).toEqual([]);
  }

  await page.getByRole('button', { name: 'Can do' }).first().click();
  await expect(page.locator('.kitchen-answer-tag', { hasText: 'Can do' })).toBeVisible();
  await page.getByRole('button', { name: 'Can’t' }).click();
  await expect(page.getByText('Clock paused: waiting for the customer to cook as it is or cancel.')).toBeVisible();
});

test('running order shows kitchen answer, equal Cook/Cancel buttons on pause, and cases after delivery', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });

  const baseOrder = buildOrderFromCart(cart, 'ACCEPTED');
  let pausedOrder: PromisedOrder = {
    ...baseOrder,
    waiting_for: 'you',
    waiting_until: '2026-12-27T04:05:00.000Z',
    waited_minutes: 1,
    choice: null,
    kitchen_requests: [
      {
        id: 'req_1',
        kind: 'leave_out',
        dish_id: dish.id,
        dish: dish.name,
        text: 'No onion',
        answer: 'cannot',
        answered_by: 'kitchen_screen',
        answered_at: '2026-12-27T04:00:20.000Z',
      },
    ],
  };

  let createdCase: Case = {
    case_id: 'case_1',
    order_id: baseOrder.order_id,
    created_at: '2026-12-27T04:10:00.000Z',
    kind: 'request_not_followed',
    dish: dish.name,
    quantity: 1,
    words: 'Still had onion',
    rule: 3,
    evidence: [
      { says: 'Kitchen answered "Can do" on No onion.', at: '2026-12-27T04:00:20.000Z' },
    ],
    result: 'refund_simulated',
    amount: dish.price,
    says: `Simulated refund of ₹${dish.price} under Rule 3.`,
    disagreed_at: null,
  };

  await replay(page, {
    '/api/orders': { ok: true, orders: [pausedOrder] },
    [`/api/orders/${baseOrder.order_id}/cases`]: { ok: true, cases: [] },
  });

  await page.route(`**/api/orders/${baseOrder.order_id}/choice`, async (route) => {
    pausedOrder = {
      ...pausedOrder,
      waiting_for: null,
      waiting_until: null,
      choice: { chose: 'cook_as_it_is', at: '2026-12-27T04:01:00.000Z' },
    };
    return route.fulfill({ json: { ok: true, order: pausedOrder } });
  });

  await page.goto('/orders');
  await page.getByRole('button', { name: new RegExp(dish.restaurant_id === 'R001' ? 'Chaat Hub 1' : baseOrder.restaurant.name) }).click();
  await expect(page.getByText('Can’t do (kitchen screen)', { exact: true })).toBeVisible();

  const cookBtn = page.getByRole('button', { name: 'Cook it as it is' });
  const cancelBtn = page.getByRole('button', { name: 'Cancel', exact: true });
  await expect(cookBtn).toBeVisible();
  await expect(cancelBtn).toBeVisible();
  const cookBox = await cookBtn.boundingBox();
  const cancelBox = await cancelBtn.boundingBox();
  expect(Math.abs((cookBox?.width ?? 0) - (cancelBox?.width ?? 0))).toBeLessThan(2);

  await cookBtn.click();
  await expect(page.getByRole('button', { name: 'Play the kitchen in a second window' })).toBeVisible();

  // Delivered order case flow
  const deliveredOrder: PromisedOrder = {
    ...buildOrderFromCart(cart, 'DELIVERED'),
    can_cancel: false,
    kitchen_requests: pausedOrder.kitchen_requests,
  };
  await replay(page, {
    '/api/orders': { ok: true, orders: [deliveredOrder] },
  });
  await page.route(`**/api/orders/${deliveredOrder.order_id}/cases`, async (route) => {
    if (route.request().method() === 'POST') {
      return route.fulfill({ json: { ok: true, case: createdCase } });
    }
    return route.fulfill({ json: { ok: true, cases: [] } });
  });
  await page.route(`**/api/cases/${createdCase.case_id}/disagree`, async (route) => {
    createdCase = { ...createdCase, result: 'with_a_person', disagreed_at: '2026-12-27T04:11:00.000Z' };
    return route.fulfill({ json: { ok: true, case: createdCase } });
  });

  await page.goto('/orders');
  await page.getByRole('button', { name: new RegExp(deliveredOrder.restaurant.name) }).click();
  await page.getByRole('button', { name: 'Something is wrong' }).click();
  await page.getByRole('button', { name: 'Request not followed' }).click();
  await page.getByRole('button', { name: 'Check the rule' }).click();
  await expect(page.getByText(`Rule 3: Simulated refund`)).toBeVisible();
  await expect(page.getByText('This demo has no support team.')).toBeVisible();
  await page.getByRole('button', { name: 'I disagree' }).click();
  await expect(page.getByText('Rule 3: Sent to a person')).toBeVisible();
});
