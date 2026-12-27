import { expect, test } from '@playwright/test';
import { buildCartFromDish, buildOrderFromCart, buildPreviewFromCart, catalog } from './fixtures';
import { replay, setup } from './helpers';

test.use({ ...setup });

const dish = catalog.dishes.find(({ price, restaurant_id }) => price > 100 && catalog.restaurants.some(({ id, is_open, city }) => id === restaurant_id && is_open && city === 'Bengaluru'))!;
const cart = buildCartFromDish(dish, 1);

test('Profile and finished order show assistant connection entry on laptop and phone', async ({ page }) => {
  const preview = buildPreviewFromCart(cart);
  const delivered = { ...buildOrderFromCart(cart, 'DELIVERED'), can_cancel: false };

  for (const [width, height] of [[1366, 768], [390, 844]] as const) {
    await page.setViewportSize({ width, height });
    await replay(page, {
      '/api/cart': { ok: true, ...cart },
      '/api/orders/preview': { ok: true, ...preview },
      'POST /api/orders': { ok: true, ...delivered },
    });

    await page.goto('/profile');
    const profileLink = page.getByRole('link', { name: 'Connect an assistant' });
    await expect(profileLink).toBeVisible();
    await expect(profileLink).toHaveAttribute('href', '/assistants');

    await page.goto('/order');
    await page.getByRole('button', { name: 'Show the bill' }).click();
    await page.locator('.sheet .live.ready').click();
    const orderLink = page.locator('.sheet').getByRole('link', { name: 'Connect an assistant' });
    await expect(orderLink).toBeVisible();
    await expect(orderLink).toHaveAttribute('href', '/assistants');
    await expect(page.locator('.sheet')).toContainText('Want to order from Claude next time?');
    await page.unrouteAll({ behavior: 'ignoreErrors' });
  }
});
