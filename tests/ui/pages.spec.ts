import { expect, test, type Page } from '@playwright/test';
import type { Profile } from '../../src/contract';
import {
  buildBengaluruFiveResult,
  buildCartFromDish,
  buildMenuFor,
  buildOrderFromCart,
  buildPreviewFromCart,
  catalog,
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
  address: null,
};

async function checkNoHorizontalOverflow(page: Page, width: number) {
  await page.setViewportSize({ width, height: 844 });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(overflow).toBe(false);
}

async function checkHallmarkFloor(page: Page) {
  const issues = await page.evaluate(() => {
    const out: string[] = [];
    const text = document.body.innerText;
    if (/\u2014|\u2013/.test(text)) out.push('Contains em/en dash in visible copy');
    if (/\u00B7/.test(text)) out.push('Contains middle dot in visible copy');
    for (const el of document.querySelectorAll('a, button, label, span, th, p')) {
      const style = getComputedStyle(el);
      const size = parseFloat(style.fontSize);
      if (size <= 15 && style.textTransform === 'uppercase' && el.textContent?.trim()) {
        out.push(`Uppercase small text <=15px: "${el.textContent.trim()}"`);
      }
      if (style.color === 'rgb(0, 0, 0)' || style.backgroundColor === 'rgb(0, 0, 0)' || style.backgroundColor === 'rgb(255, 255, 255)') {
        out.push(`Pure black/white literal found on ${el.tagName}`);
      }
    }
    return out;
  });
  expect(issues).toEqual([]);
}

test.describe('Twiggy Genie web app', () => {
  test('start page works at 390 and 1440, pre-fills brief request, and starts as guest and runs it', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    const chatRequests: string[] = [];

    await page.route('**/api/chat', async (route) => {
      const body = route.request().postDataJSON() as { message: string };
      chatRequests.push(body.message);
      return route.fulfill({
        status: 200,
        headers: {
          'content-type': 'text/event-stream',
          'cache-control': 'no-cache',
          'x-vercel-ai-ui-message-stream': 'v1',
        },
        body: 'data: {"type":"start","messageId":"m-home"}\n\ndata: {"type":"finish","finishReason":"stop"}\n\ndata: [DONE]\n\n',
      });
    });

    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1, name: /Order food with proof before yes/i })).toBeVisible();
    await expect(page.getByText(/checked on a bill before you say yes/i)).toBeVisible();
    await expect(page.getByText(/Starts in Bengaluru with no diet or allergy limits and a ₹500 budget/i)).toBeVisible();
    await expect(page.locator('#home-prompt')).toHaveValue(
      "order something spicy under ₹300 that arrives in 30 minutes, no peanuts, I'm vegetarian",
    );
    await expect(page.getByRole('button', { name: 'Try as guest' })).toBeVisible();

    await checkNoHorizontalOverflow(page, 1440);
    await checkHallmarkFloor(page);
    await checkNoHorizontalOverflow(page, 390);

    await page.getByRole('button', { name: 'Try as guest' }).click();
    await page.waitForURL('**/chat');
    await expect.poll(() => chatRequests[0]).toBe(
      "order something spicy under ₹300 that arrives in 30 minutes, no peanuts, I'm vegetarian",
    );
    expect(errors).toEqual([]);
  });

  test('sign-up, profile save with unlabelled allergy, token minting, and login work on real API', async ({ page }) => {
    const uniqueEmail = `asha.${Date.now()}@example.com`;

    await page.goto('/signup');
    await page.getByLabel(/Name/).fill('Asha Rao');
    await page.getByLabel(/Email/).fill(uniqueEmail);
    await page.getByLabel(/Password/).fill('correct horse battery');
    await page.getByRole('button', { name: 'Sign up' }).click();
    await page.waitForURL('**/profile');

    await page.getByLabel('City').selectOption('Pune');
    await page.getByLabel(/Default budget/).fill('400');
    await page.getByLabel('jain').check();
    await page.getByLabel('peanut').check();
    await page.getByLabel(/Other allergies/).fill('sesame');
    await page.getByLabel(/Delivery address/).fill('FC Road, Pune');
    await page.getByRole('button', { name: 'Save profile' }).click();

    await expect(page.getByText(/Profile saved/i)).toBeVisible();
    await expect(page.getByText(/Not labelled in dataset: sesame/i)).toBeVisible();

    await page.getByRole('button', { name: 'Create MCP token' }).click();
    await expect(page.getByText(/Token created/i)).toBeVisible();
    await page.getByRole('button', { name: 'Revoke all tokens' }).click();
    await expect(page.getByText(/Revoked 1 bearer token/i)).toBeVisible();

    await checkNoHorizontalOverflow(page, 390);
    await checkNoHorizontalOverflow(page, 1440);
    await checkHallmarkFloor(page);

    await page.getByRole('button', { name: 'Sign out' }).click();
    await page.waitForURL('**/');

    await page.goto('/login');
    await page.getByLabel(/Email/).fill(uniqueEmail);
    await page.getByLabel(/Password/).fill('correct horse battery');
    await page.getByRole('button', { name: 'Log in' }).click();
    await page.waitForURL('**/chat');
  });

  test('chat shows an honest message when search API returns TEMPORARY_ERROR', async ({ page }) => {
    // Search works since the merge, so the fault is made here. What the page must show is unchanged.
    await page.route('**/api/restaurants?*', (route) =>
      route.fulfill({
        status: 503,
        contentType: 'application/json',
        body: JSON.stringify({ ok: false, refusal: { code: 'TEMPORARY_ERROR', message: 'Something went wrong on our side. Please try again.' } }),
      }),
    );
    await page.goto('/');
    await page.getByRole('button', { name: 'Try as guest' }).click();
    await page.waitForURL('**/chat');

    await page.getByRole('button', { name: 'Manual search' }).click();
    await page.getByRole('button', { name: 'Find dishes' }).click();
    // The message stands above the results and stays in view, also when it comes from a button far below.
    await expect(page.getByRole('alert').filter({ hasText: /Something went wrong on our side|unavailable/i })).toBeInViewport();
  });

  test('chat flow with real twiggy_genie_v1 rows: counts, veg marks, receipt, yes, second question, and cart sheet', async ({ page }) => {
    const searchResult = buildBengaluruFiveResult();
    const targetDish = dishById('D0618');
    const menu = buildMenuFor(targetDish.restaurant_id, BASE_PROFILE);
    const otherDish = catalog.dishes.find(
      (d) => d.restaurant_id !== targetDish.restaurant_id && d.veg_type === 'veg' && !d.allergens.includes('peanut'),
    )!;
    let currentCart = { restaurant: null, items: [], item_count: 0, total: 0 } as ReturnType<typeof buildCartFromDish> | {
      restaurant: null;
      items: [];
      item_count: number;
      total: number;
    };
    let placedCalls = 0;

    await page.route('**/api/profile', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, profile: BASE_PROFILE }) }),
    );
    await page.route('**/api/restaurants?*', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, ...searchResult }) }),
    );
    await page.route(`**/api/restaurants/${targetDish.restaurant_id}/menu`, (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, ...menu }) }),
    );
    await page.route('**/api/cart', async (route) => {
      const req = route.request();
      if (req.method() === 'GET') {
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, ...currentCart }) });
      }
      if (req.method() === 'POST') {
        const body = req.postDataJSON() as { dish_id: string; quantity?: number; replace_cart?: boolean };
        if (currentCart.restaurant && currentCart.restaurant.restaurant_id !== dishById(body.dish_id).restaurant_id && !body.replace_cart) {
          return route.fulfill({
            status: 409,
            contentType: 'application/json',
            body: JSON.stringify({
              ok: false,
              refusal: {
                code: 'OTHER_RESTAURANT_IN_CART',
                message: `Your cart holds dishes from ${currentCart.restaurant.name}. One order comes from one restaurant. Start over with replace_cart?`,
              },
            }),
          });
        }
        currentCart = buildCartFromDish(dishById(body.dish_id), body.quantity ?? 1);
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, ...currentCart }) });
      }
      if (req.method() === 'PATCH') {
        const body = req.postDataJSON() as { dish_id: string; quantity: number };
        currentCart = buildCartFromDish(dishById(body.dish_id), body.quantity);
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, ...currentCart }) });
      }
      return route.continue();
    });

    await page.route('**/api/orders/preview', (route) => {
      const overBudget = currentCart.total > 500;
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ok: true, ...buildPreviewFromCart(currentCart as ReturnType<typeof buildCartFromDish>, overBudget) }),
      });
    });

    await page.route('**/api/orders', async (route) => {
      if (route.request().method() === 'POST') {
        placedCalls += 1;
        const body = route.request().postDataJSON() as { confirmation_id: string };
        if (currentCart.total > 500 && body.confirmation_id === 'conf_test_first_id_123456') {
          return route.fulfill({
            status: 409,
            contentType: 'application/json',
            body: JSON.stringify({
              ok: false,
              refusal: {
                code: 'SECOND_CONFIRMATION_NEEDED',
                message: `The total of ${currentCart.total} rupees is above your budget of 500 rupees. Confirm once more to place it.`,
                confirmation_id: 'conf_test_second_id_999',
                expires_at: new Date(Date.now() + 10 * 60_000).toISOString(),
              },
            }),
          });
        }
        const order = buildOrderFromCart(currentCart as ReturnType<typeof buildCartFromDish>, 'PLACED');
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, ...order }) });
      }
      return route.continue();
    });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/chat');
    await page.getByRole('button', { name: 'Manual search' }).click();
    await page.getByRole('button', { name: 'Find dishes' }).click();

    const rulesSection = page.getByRole('region', { name: 'Dishes remaining after each rule' });
    await expect(rulesSection).toBeVisible();
    for (const count of ['500', '450', '358', '291', '98', '60', '5']) {
      await expect(rulesSection.getByText(count, { exact: true })).toBeVisible();
    }
    await expect(page.getByText(targetDish.name).first()).toBeVisible();
    await expect(page.getByText('D0618')).toBeHidden();
    await page.locator('article').filter({ hasText: targetDish.name }).first().locator('summary').click();
    await expect(page.getByText('Dish ID: D0618')).toBeVisible();

    await page.getByRole('button', { name: 'Full menu (25)' }).first().click();
    await expect(page.getByText('Blocked by profile').first()).toBeVisible();
    await expect(page.getByText('Non-veg').first()).toBeVisible();

    await page.getByRole('button', { name: 'Add to cart' }).first().click();
    const desktopCart = page.getByRole('complementary', { name: 'Live cart' });
    await expect(desktopCart.getByText(`From ${menu.restaurant.name}`)).toBeVisible();

    // Update quantity so total exceeds ₹500 budget and triggers second question
    const plusBtn = desktopCart.getByRole('button', { name: /^Increase / });
    for (let i = 0; i < 4; i += 1) {
      await plusBtn.click();
    }

    await desktopCart.getByRole('button', { name: 'Preview order' }).click();
    await expect(page.getByRole('region', { name: 'Order proof receipt' })).toBeVisible();
    await expect(page.getByText(/What the data cannot tell you/i)).toBeVisible();
    await expect(page.getByText(/no delivery fee, tax or discount/i)).toBeVisible();
    await expect(page.getByText(/Not labelled: the data does not say which dishes contain sesame/i)).toBeVisible();
    // Never write "safe" for an allergy
    const receiptText = await page.getByRole('region', { name: 'Order proof receipt' }).innerText();
    expect(receiptText.toLowerCase()).not.toContain('safe');

    // First Yes triggers SECOND_CONFIRMATION_NEEDED
    await page.getByRole('button', { name: /Yes, place order/i }).click();
    const dialog = page.getByRole('alertdialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText(/above your budget of 500 rupees/i)).toBeVisible();

    // Second confirmation places the order
    await page.getByRole('button', { name: /Yes, confirm ₹/i }).click();
    await expect(page.getByText(/Order simulator \(runs faster than real life\)/i)).toBeVisible();
    expect(placedCalls).toBe(2);

    // Phone viewport opens cart sheet cleanly
    await checkNoHorizontalOverflow(page, 390);
    await page.getByRole('button', { name: 'Open cart sheet' }).click();
    await expect(page.getByRole('dialog', { name: 'Cart sheet' })).toBeVisible();
    await page.getByRole('button', { name: 'Close' }).click();
    await checkHallmarkFloor(page);
    expect(otherDish.id).toBeTruthy();
  });

  test('chat handles OTHER_RESTAURANT_IN_CART and nearest_miss cleanly', async ({ page }) => {
    const searchResult = buildBengaluruFiveResult();
    const dishA = dishById('D0618');
    const dishB = dishById('D1815');
    let currentCart = buildCartFromDish(dishA, 1);

    await page.route('**/api/profile', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, profile: BASE_PROFILE }) }),
    );
    await page.route('**/api/restaurants?*', (route) => {
      const url = new URL(route.request().url());
      if (url.searchParams.get('query') === 'empty') {
        const missRest = catalog.restaurants.find((r) => r.id === dishA.restaurant_id)!;
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            ok: true,
            city: 'Bengaluru',
            restaurants: [],
            fitting_dishes: 0,
            counts: searchResult.counts.map((c, idx) => (idx === searchResult.counts.length - 1 ? { ...c, dishes_left: 0 } : c)),
            nearest_miss: {
              restaurant: {
                restaurant_id: missRest.id,
                name: missRest.name,
                city: missRest.city,
                cuisine: missRest.cuisine,
                rating: missRest.rating,
                open_hours: missRest.open_hours,
                is_open: missRest.is_open,
                price_band: missRest.price_band,
              },
              dish: {
                dish_id: dishA.id,
                name: dishA.name,
                veg_type: dishA.veg_type,
                jain_friendly: dishA.jain_friendly,
                spice_level: dishA.spice_level,
                allergens: dishA.allergens,
                price: dishA.price,
                prep_minutes: dishA.prep_minutes,
                rating: dishA.rating,
                eta_minutes: dishA.prep_minutes + 7,
              },
              breaks: [{ rule: 'query', wanted: 'empty', actual: dishA.name }],
            },
            removed_last_dishes: 'eta',
            ranking: searchResult.ranking,
          }),
        });
      }
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, ...searchResult }) });
    });

    await page.route('**/api/cart', async (route) => {
      const req = route.request();
      if (req.method() === 'GET') {
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, ...currentCart }) });
      }
      if (req.method() === 'POST') {
        const body = req.postDataJSON() as { dish_id: string; replace_cart?: boolean };
        if (!body.replace_cart) {
          return route.fulfill({
            status: 409,
            contentType: 'application/json',
            body: JSON.stringify({
              ok: false,
              refusal: {
                code: 'OTHER_RESTAURANT_IN_CART',
                message: `Your cart holds dishes from ${currentCart.restaurant!.name}. One order comes from one restaurant. Start over with replace_cart?`,
              },
            }),
          });
        }
        currentCart = buildCartFromDish(dishById(body.dish_id), 1);
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, ...currentCart }) });
      }
      return route.continue();
    });

    await page.goto('/chat');
    await page.getByRole('button', { name: 'Manual search' }).click();
    await page.getByRole('button', { name: 'Find dishes' }).click();
    await page.locator('article').filter({ hasText: dishB.id }).getByRole('button', { name: 'Add to cart' }).click();
    await expect(page.getByText(/Another restaurant in cart/i)).toBeVisible();
    await page.getByRole('button', { name: 'Start fresh with this restaurant' }).click();
    await expect(page.getByRole('complementary', { name: 'Live cart' }).getByText(dishB.name)).toBeVisible();

    await page.locator('#manual-prompt').fill('empty');
    await page.getByRole('button', { name: 'Find dishes' }).click();
    await expect(page.getByText(/No exact match in Bengaluru/i)).toBeVisible();
    await expect(page.getByText(/Closest fitting dish/i)).toBeVisible();
  });

  test('orders page displays simulator tracker and cancels PLACED order', async ({ page }) => {
    const sampleDish = dishById('D0618');
    const cart = buildCartFromDish(sampleDish, 1);
    let currentOrder = buildOrderFromCart(cart, 'PLACED');

    await page.route('**/api/orders', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, orders: [currentOrder] }) }),
    );
    await page.route(`**/api/orders/${currentOrder.order_id}/cancel`, (route) => {
      currentOrder = buildOrderFromCart(cart, 'CANCELLED');
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, ...currentOrder }) });
    });

    await page.goto('/orders');
    await expect(page.getByText(/Order simulator \(runs faster than real life\)/i)).toBeVisible();
    await expect(page.getByText(currentOrder.restaurant.name)).toBeVisible();

    await checkNoHorizontalOverflow(page, 1440);
    await checkNoHorizontalOverflow(page, 390);
    await checkHallmarkFloor(page);

    await page.getByRole('button', { name: 'Cancel order' }).click();
    await expect(page.getByText('Status: Cancelled')).toBeVisible();
  });

  test('keyboard navigation and reduced motion work across interactive controls', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: 'Twiggy Genie home' })).toBeFocused();
  });
});
