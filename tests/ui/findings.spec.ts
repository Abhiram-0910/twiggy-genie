import { expect, test } from '@playwright/test';
import type { Profile } from '../../src/contract';
import {
  buildBengaluruFiveResult,
  buildCartFromDish,
  buildOrderFromCart,
  buildPreviewFromCart,
  dishById,
  findCachedChromium,
} from './fixtures';

const executablePath = findCachedChromium();
if (executablePath) {
  test.use({ launchOptions: { executablePath } });
}

const BASE_PROFILE: Profile = {
  city: 'Bengaluru',
  diet: 'veg',
  allergens: ['peanut'],
  unlabelled_allergies: ['sesame'],
  budget: 500,
  address: { text: 'Indiranagar, Bengaluru', lat: 12.97, lng: 77.64 },
};

test.describe('Part A regression tests for data and limit safety', () => {
  test('profile load failure hides defaults and retry loads stored allergens; city change clears old coordinates', async ({ page }) => {
    let failFirst = true;
    let savedBody: Record<string, unknown> | null = null;

    await page.route('**/api/profile', async (route) => {
      if (route.request().method() === 'GET') {
        if (failFirst) {
          failFirst = false;
          return route.fulfill({
            status: 503,
            contentType: 'application/json',
            body: JSON.stringify({ ok: false, refusal: { code: 'TEMPORARY_ERROR', message: 'Database waking up.' } }),
          });
        }
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, profile: BASE_PROFILE }) });
      }
      if (route.request().method() === 'PUT') {
        savedBody = route.request().postDataJSON() as Record<string, unknown>;
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            ok: true,
            profile: { ...BASE_PROFILE, city: 'Pune', address: { text: 'Indiranagar, Bengaluru', lat: null, lng: null } },
          }),
        });
      }
      return route.continue();
    });

    await page.goto('/profile');
    await expect(page.getByText(/Database waking up/i)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Save profile' })).toHaveCount(0);

    await page.getByRole('button', { name: 'Retry loading profile' }).click();
    await expect(page.getByLabel('peanut')).toBeChecked();
    await expect(page.getByLabel(/Latitude/)).toHaveValue('12.97');

    await page.getByLabel('City').selectOption('Pune');
    await expect(page.getByLabel(/Latitude/)).toHaveValue('');
    await expect(page.getByLabel(/Longitude/)).toHaveValue('');
    await expect(page.getByText(/Map coordinates cleared/i)).toBeVisible();

    await page.getByRole('button', { name: 'Save profile' }).click();
    await expect(page.getByText(/Profile saved/i)).toBeVisible();
    expect(savedBody).toMatchObject({ city: 'Pune', allergens: ['peanut', 'sesame'], address: { lat: null, lng: null } });
  });

  test('guest cannot revoke all tokens and lose session; returning guest skips confirm on empty cart and asks when cart has items', async ({ page }) => {
    let cartItems: unknown[] = [];
    await page.route('**/api/profile', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, profile: BASE_PROFILE }) }),
    );
    await page.route('**/api/cart', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ok: true, restaurant: null, items: cartItems, item_count: cartItems.length, total: cartItems.length * 272 }),
      }),
    );
    await page.route('**/api/eval/token', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ token: 'tok_guest_1' }) }),
    );

    await page.goto('/');
    await page.getByRole('button', { name: 'Ask Genie' }).click();
    await page.waitForURL('**/chat');

    await page.goto('/profile');
    await expect(page.getByRole('button', { name: 'Revoke all tokens' })).toBeDisabled();
    await expect(page.getByText(/Revoking all tokens is disabled for guests/i)).toBeVisible();

    // Empty cart: returning guest goes straight to chat without "Replace your active session?"
    await page.goto('/');
    await page.getByRole('button', { name: 'Ask Genie' }).click();
    await page.waitForURL('**/chat');
    await expect(page.getByRole('alertdialog')).toHaveCount(0);

    // Non-empty cart: asks before replacing session
    cartItems = [{ dish_id: 'D0618', name: 'Mysore Masala Dosa', quantity: 1, unit_price: 272, line_total: 272 }];
    await page.goto('/');
    await page.getByRole('button', { name: 'Ask Genie' }).click();
    await expect(page.getByRole('alertdialog')).toContainText(/Replace your active session/i);
    await expect(page.getByRole('link', { name: 'Keep current session' })).toBeVisible();
  });

  test('parse rules, replacing limits, invalid 0 limit, and invalidating preview on limit edit or Hold on', async ({ page }) => {
    const searchResult = buildBengaluruFiveResult();
    const dish = dishById('D0618');
    const cart = buildCartFromDish(dish, 3);
    const searchUrls: string[] = [];
    let previewCalls = 0;

    await page.route('**/api/profile', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, profile: BASE_PROFILE }) }),
    );
    await page.route('**/api/cart', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, ...cart }) }),
    );
    await page.route('**/api/restaurants?*', (route) => {
      searchUrls.push(route.request().url());
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, ...searchResult }) });
    });
    await page.route('**/api/orders/preview', (route) => {
      previewCalls += 1;
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ok: true, ...buildPreviewFromCart(cart, true) }),
      });
    });
    await page.route('**/api/orders', (route) =>
      route.fulfill({
        status: 409,
        contentType: 'application/json',
        body: JSON.stringify({
          ok: false,
          refusal: {
            code: 'SECOND_CONFIRMATION_NEEDED',
            message: 'Above your budget. Confirm once more.',
            confirmation_id: 'conf_second_999',
            expires_at: new Date(Date.now() + 60_000).toISOString(),
          },
        }),
      }),
    );

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/chat');
    await page.getByRole('button', { name: 'Manual search' }).click();

    // "within 30 minutes" must not become max_price=30
    await page.locator('#manual-prompt').fill('not spicy egg fried rice within 30 minutes under 1,200 for dinner two');
    await page.getByRole('button', { name: 'Find dishes' }).click();
    await expect.poll(() => searchUrls.length).toBe(1);
    const firstParams = new URL(searchUrls[0]!).searchParams;
    expect(firstParams.get('max_price')).toBe('1200');
    expect(firstParams.get('max_eta_minutes')).toBe('30');
    expect(firstParams.get('max_spice')).toBe('1');
    expect(firstParams.get('min_spice')).toBeNull();
    expect(firstParams.get('query')).toBe('egg fried rice');

    const desktopCart = page.getByRole('complementary', { name: 'Live cart' });
    await expect(desktopCart.getByLabel('Max rupees')).toHaveValue('1200');
    await expect(desktopCart.getByLabel('Max minutes')).toHaveValue('30');

    // Later search with new limits replaces the old ones in Max rupees and Max minutes
    await page.locator('#manual-prompt').fill('less than 250 rupees in 20 minutes');
    await page.getByRole('button', { name: 'Find dishes' }).click();
    await expect(desktopCart.getByLabel('Max rupees')).toHaveValue('250');
    await expect(desktopCart.getByLabel('Max minutes')).toHaveValue('20');

    // 0 or negative limit is refused instead of dropped silently
    await desktopCart.getByLabel('Max rupees').fill('0');
    await desktopCart.getByRole('button', { name: 'Preview order' }).click();
    await expect(page.locator('[role="alert"]:not(#__next-route-announcer__)')).toContainText(/Max rupees must be above 0/i);
    expect(previewCalls).toBe(0);

    // Valid preview shows receipt and Yes button; changing Max rupees clears receipt and Yes button
    await desktopCart.getByLabel('Max rupees').fill('900');
    await desktopCart.getByRole('button', { name: 'Preview order' }).click();
    await expect(page.getByRole('region', { name: 'Order proof receipt' })).toBeVisible();
    await expect(page.getByRole('button', { name: /Yes, order for/ })).toBeVisible();

    await desktopCart.getByText('Limits and group order').click();
    await desktopCart.getByLabel('Max rupees').fill('800');
    await expect(page.getByRole('region', { name: 'Order proof receipt' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Yes, order for/ })).toHaveCount(0);

    // Hold on after second question does not bring back the used Yes button
    await desktopCart.getByRole('button', { name: 'Preview order' }).click();
    await page.getByRole('button', { name: /Yes, order for/ }).click();
    await expect(page.getByRole('alertdialog')).toBeVisible();
    await page.getByRole('button', { name: /Hold on/i }).click();
    await expect(page.getByRole('button', { name: /Yes, order for/ })).toHaveCount(0);
  });

  test('failed cart load shows retry error, second order receipt appears after order, and tracker refreshes in chat', async ({ page }) => {
    const searchResult = buildBengaluruFiveResult();
    const dish = dishById('D0618');
    let failCartOnce = true;
    let currentCart = { restaurant: null, items: [], item_count: 0, total: 0 } as ReturnType<typeof buildCartFromDish> | {
      restaurant: null; items: []; item_count: 0; total: number;
    };
    let placedCount = 0;
    let trackCount = 0;

    await page.route('**/api/profile', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, profile: BASE_PROFILE }) }),
    );
    await page.route('**/api/restaurants?*', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, ...searchResult }) }),
    );
    await page.route('**/api/cart', async (route) => {
      if (route.request().method() === 'GET') {
        if (failCartOnce) {
          failCartOnce = false;
          return route.fulfill({
            status: 503,
            contentType: 'application/json',
            body: JSON.stringify({ ok: false, refusal: { code: 'TEMPORARY_ERROR', message: 'Cart service unavailable.' } }),
          });
        }
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, ...currentCart }) });
      }
      if (route.request().method() === 'POST') {
        currentCart = buildCartFromDish(dish, 1);
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, ...currentCart }) });
      }
      return route.continue();
    });
    await page.route('**/api/orders/preview', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, ...buildPreviewFromCart(currentCart as ReturnType<typeof buildCartFromDish>, false) }) }),
    );
    await page.route('**/api/orders', (route) => {
      placedCount += 1;
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ok: true, ...buildOrderFromCart(currentCart as ReturnType<typeof buildCartFromDish>, 'PLACED'), order_id: `ord_${placedCount}` }),
      });
    });
    await page.route('**/api/orders/ord_*/stream', (route) => {
      trackCount += 1;
      return route.fulfill({
        status: 200,
        contentType: 'text/event-stream',
        body: `data: ${JSON.stringify({ ...buildOrderFromCart(currentCart as ReturnType<typeof buildCartFromDish>, 'ACCEPTED'), order_id: `ord_${placedCount}` })}\n\n`,
      });
    });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/chat');

    const desktopCart = page.getByRole('complementary', { name: 'Live cart' });
    await expect(desktopCart.getByText(/Could not load cart/i)).toBeVisible();
    await desktopCart.getByRole('button', { name: 'Retry cart' }).click();
    await expect(desktopCart.getByText(/No dishes added yet/i)).toBeVisible();

    await page.getByRole('button', { name: 'Manual search' }).click();
    await page.getByRole('button', { name: 'Find dishes' }).click();
    await page.getByRole('button', { name: 'Add to cart' }).first().click();
    await desktopCart.getByRole('button', { name: 'Preview order' }).click();
    await page.getByRole('button', { name: /Yes, order for/ }).click();
    await expect(page.getByText(/Simulated kitchen, faster than real life/i)).toBeVisible();
    await expect(desktopCart.getByText('ord_1')).toBeVisible();

    // The tracker follows the order stream, also for an order placed by hand
    await expect.poll(() => trackCount, { timeout: 7000 }).toBeGreaterThan(0);
    await expect(page.locator('li[aria-current="step"]')).toHaveText('Accepted');

    // Adding a dish and previewing again works without a new search
    await page.getByRole('button', { name: 'Add to cart' }).first().click();
    await desktopCart.getByRole('button', { name: 'Preview order' }).click();
    await expect(page.getByRole('region', { name: 'Order proof receipt' })).toBeVisible();
  });

  test('orders page keeps cancel refusal across background refreshes and auth forms recover on network failure', async ({ page }) => {
    const order = buildOrderFromCart(buildCartFromDish(dishById('D0618'), 1), 'PLACED');
    let listCalls = 0;

    await page.route('**/api/orders', (route) => {
      listCalls += 1;
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, orders: [order] }) });
    });
    await page.route(`**/api/orders/${order.order_id}/cancel`, (route) =>
      route.fulfill({
        status: 409,
        contentType: 'application/json',
        body: JSON.stringify({ ok: false, refusal: { code: 'CANNOT_CANCEL', message: 'Kitchen is already preparing this order.' } }),
      }),
    );

    await page.goto('/orders');
    await page.getByRole('button', { name: 'Cancel order' }).click();
    await expect(page.getByText(/Kitchen is already preparing this order/i)).toBeVisible();

    // Wait for automatic 5s poll to run and confirm refusal stays visible
    await expect.poll(() => listCalls, { timeout: 7000 }).toBeGreaterThan(1);
    await expect(page.getByText(/Kitchen is already preparing this order/i)).toBeVisible();

    // Login recovers button state on connection drop
    await page.route('**/api/auth/sign-in/email', (route) => route.abort('failed'));
    await page.goto('/login');
    await page.getByLabel(/Email/).fill('asha@example.com');
    await page.getByLabel(/Password/).fill('correct horse battery');
    await page.getByRole('button', { name: 'Log in' }).click();
    await expect(page.getByRole('button', { name: 'Log in' })).toBeEnabled();
    await expect(page.locator('[role="alert"]:not(#__next-route-announcer__)')).toBeVisible();

    // Signup recovers button state on connection drop
    await page.route('**/api/auth/sign-up/email', (route) => route.abort('failed'));
    await page.goto('/signup');
    await page.getByLabel(/Name/).fill('Asha Rao');
    await page.getByLabel(/Email/).fill('asha@example.com');
    await page.getByLabel(/Password/).fill('correct horse battery');
    await page.getByRole('button', { name: 'Sign up' }).click();
    await expect(page.getByRole('button', { name: 'Sign up' })).toBeEnabled();
    await expect(page.locator('[role="alert"]:not(#__next-route-announcer__)')).toBeVisible();
  });
});
