import { expect, test } from '@playwright/test';
import { STATUS_SECONDS } from '@/contract/policy';
import { CANCEL_NOTE } from '@/domain/receipt';
import { buildCartFromDish, buildOrderFromCart, buildPreviewFromCart, catalog } from './fixtures';
import { replay, setup } from './helpers';

test.use({ ...setup });

// Pick a Bengaluru restaurant and a dish under the ₹500 budget so preview does not trigger asksAgain.
const openBengaluru = catalog.restaurants.find((r) => r.city === 'Bengaluru' && r.is_open)!;
const menuDishes = catalog.dishes.filter((d) => d.restaurant_id === openBengaluru.id && d.price <= 450 && d.price >= 120);
const pricey = menuDishes.reduce((best, d) => (d.price > best.price ? d : best), menuDishes[0]!);
const cheaperPrice = Math.max(50, pricey.price - 40);
const cheaperDishId = `${pricey.id}_cheap`;

test('browse & menu show why a dish is first (/ranking) and kitchen name_note', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });

  await replay(page, {
    '/api/restaurants': {
      ok: true,
      city: 'Bengaluru',
      counts: [],
      fitting_dishes: 5,
      restaurants: [
        {
          restaurant_id: openBengaluru.id,
          name: `${openBengaluru.name} Dosa House`,
          city: openBengaluru.city,
          cuisine: openBengaluru.cuisine,
          rating: openBengaluru.rating,
          is_open: true,
          open_hours: openBengaluru.open_hours,
          distance_km: 1.8,
          name_note: 'The name says dosa, the menu has none.',
          fitting_dishes: 3,
          why: 'First, because it has the highest dish rating of the 3 that fit.',
          dishes: [
            {
              dish_id: pricey.id,
              name: pricey.name,
              price: pricey.price,
              veg_type: pricey.veg_type,
              jain_friendly: pricey.jain_friendly,
              spice_level: pricey.spice_level,
              rating: pricey.rating,
              prep_minutes: pricey.prep_minutes,
              allergens: pricey.allergens,
              eta_minutes: 25,
            },
          ],
        },
      ],
      nearest_miss: null,
      removed_last_dishes: null,
      ranking: 'Higher dish rating comes first, then shorter ETA, lower price, and dish ID in ascending order.',
    },
    [`/api/restaurants/${openBengaluru.id}/menu`]: {
      ok: true,
      restaurant: {
        restaurant_id: openBengaluru.id,
        name: `${openBengaluru.name} Dosa House`,
        city: openBengaluru.city,
        cuisine: openBengaluru.cuisine,
        rating: openBengaluru.rating,
        is_open: true,
        open_hours: openBengaluru.open_hours,
        name_note: 'The name says dosa, the menu has none.',
        kitchen_record: {
          restaurant_id: openBengaluru.id,
          answered_deliveries: 3,
          dishes: 6,
          dishes_right: 5,
          requests: 4,
          requests_kept: 4,
        },
      },
      dishes: [
        {
          dish_id: pricey.id,
          name: pricey.name,
          price: pricey.price,
          veg_type: pricey.veg_type,
          jain_friendly: pricey.jain_friendly,
          spice_level: pricey.spice_level,
          rating: pricey.rating,
          prep_minutes: pricey.prep_minutes,
          allergens: pricey.allergens,
          allowed: true,
          why: 'Fits your rules.',
          eta_minutes: 25,
        },
      ],
    },
  });

  await page.goto('/browse');
  await expect(page.getByText('First, because it has the highest dish rating of the 3 that fit.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'How ranking works' })).toHaveAttribute('href', '/ranking');
  await expect(page.getByText('The name says dosa, the menu has none.').first()).toBeVisible();
  await expect(page.getByText('Demo record across 3 answered orders: 5 of 6 dishes right, 4 of 4 requests kept.')).toBeVisible();
});

test('bill shows cheaper swap button and free cancel time, running order shows cancel seconds', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });

  // Check Bill: cheaper swap + cancel-at-no-cost line before Yes
  const expensiveCart = buildCartFromDish(pricey, 1);
  const cheaperCart = buildCartFromDish({ ...pricey, id: cheaperDishId, price: cheaperPrice }, 1);
  const expensivePreview = buildPreviewFromCart(expensiveCart);
  const cancelNote = CANCEL_NOTE;
  const swapNote = `${pricey.name}: the same dish is also listed here for ${cheaperPrice} rupees, ${pricey.price - cheaperPrice} less.`;
  const cheaperPreview = {
    ...expensivePreview,
    receipt: {
      ...expensivePreview.receipt,
      items: cheaperCart.items,
      total: cheaperPrice,
      not_known: [cancelNote],
    },
  };

  let currentCart = expensiveCart;
  let currentPreview = {
    ...expensivePreview,
    receipt: {
      ...expensivePreview.receipt,
      not_known: [swapNote, cancelNote],
    },
  };
  const patches: Array<{ dish_id: string; quantity: number }> = [];

  await replay(page, {
    [`/api/restaurants/${openBengaluru.id}/menu`]: {
      ok: true,
      restaurant: {
        restaurant_id: openBengaluru.id,
        name: openBengaluru.name,
        city: openBengaluru.city,
        cuisine: openBengaluru.cuisine,
        rating: openBengaluru.rating,
        is_open: true,
        open_hours: openBengaluru.open_hours,
      },
      dishes: [
        {
          dish_id: pricey.id,
          name: pricey.name,
          price: pricey.price,
          veg_type: pricey.veg_type,
          jain_friendly: pricey.jain_friendly,
          spice_level: pricey.spice_level,
          rating: pricey.rating,
          prep_minutes: pricey.prep_minutes,
          allergens: pricey.allergens,
          allowed: true,
          why: 'Fits your rules.',
          eta_minutes: 25,
        },
        {
          dish_id: cheaperDishId,
          name: pricey.name,
          price: cheaperPrice,
          veg_type: pricey.veg_type,
          jain_friendly: pricey.jain_friendly,
          spice_level: pricey.spice_level,
          rating: pricey.rating,
          prep_minutes: pricey.prep_minutes,
          allergens: pricey.allergens,
          allowed: true,
          why: 'Fits your rules.',
          eta_minutes: 25,
        },
      ],
    },
  });

  await page.route('**/api/cart', (route) => {
    if (route.request().method() === 'PATCH') {
      const body = route.request().postDataJSON() as { dish_id: string; quantity: number };
      patches.push(body);
      if (body.dish_id === cheaperDishId && body.quantity > 0) {
        currentCart = cheaperCart;
        currentPreview = {
          ...cheaperPreview,
          receipt: { ...cheaperPreview.receipt, not_known: [cancelNote] },
        };
      }
      return route.fulfill({ json: { ok: true, ...currentCart } });
    }
    return route.fulfill({ json: { ok: true, ...currentCart } });
  });
  await page.route('**/api/orders/preview', (route) =>
    route.fulfill({
      json: {
        ok: true,
        ...currentPreview,
        receipt: { ...currentPreview.receipt, expires_at: new Date(Date.now() + 600_000).toISOString() },
      },
    }),
  );

  await page.goto('/order');
  await page.getByRole('button', { name: 'Show the bill' }).click();
  await expect(page.getByText(`Cancel at no cost up to ${STATUS_SECONDS.preparing} seconds after yes.`)).toBeVisible();
  const swapBtn = page.getByRole('button', { name: `Switch to ₹${cheaperPrice}` });
  await expect(swapBtn).toBeVisible();
  await swapBtn.click();

  await expect.poll(() => patches.length).toBe(2);
  expect(patches[0]).toMatchObject({ dish_id: cheaperDishId, quantity: 1 });
  expect(patches[1]).toMatchObject({ dish_id: pricey.id, quantity: 0 });
  await expect(page.getByRole('button', { name: new RegExp(`Yes, order for ₹${cheaperPrice}`) })).toBeVisible();

  // Check running order shows seconds left to cancel at no cost
  const expectedCancelLeft = 5 + (STATUS_SECONDS.preparing - STATUS_SECONDS.accepted);
  const runningOrder = {
    ...buildOrderFromCart(cheaperCart, 'PLACED'),
    seconds_to_next: 5,
    can_cancel: true,
  };
  await page.route('**/api/orders', (route) => {
    if (route.request().method() === 'POST') return route.fulfill({ json: { ok: true, ...runningOrder } });
    return route.fulfill({ json: { ok: true, orders: [runningOrder] } });
  });
  // No news after the first: the page counts by itself.
  await page.route('**/api/orders/*/stream', () => undefined);
  await page.getByRole('button', { name: new RegExp(`Yes, order for ₹${cheaperPrice}`) }).click();
  const left = async () => Number((await page.locator('.cancel-left').innerText()).match(/^(\d+) seconds left to cancel at no cost\.$/)?.[1]);
  const goesDown = async () => {
    const first = await left();
    expect(first).toBeLessThanOrEqual(expectedCancelLeft);
    await expect.poll(left).toBeLessThan(first);
  };
  await goesDown();
  await page.getByRole('link', { name: 'Orders', exact: true }).first().click();
  await expect(page).toHaveURL(/\/orders/);
  await goesDown();
});
