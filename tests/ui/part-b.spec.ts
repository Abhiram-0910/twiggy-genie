import { expect, test } from '@playwright/test';
import { findCachedChromium } from './fixtures';

const executablePath = findCachedChromium();
if (executablePath) {
  test.use({ launchOptions: { executablePath } });
}

test('Part B the bill is an Indian cash memo built from the real dataset, with no invented fields, and home fits without scrolling', async ({ page, request }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');

  // Home shows no claims and no example bill: the only bill is the one of a real order
  await expect(page.getByText('Five checks on every bill')).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Order proof receipt' })).toHaveCount(0);
  const askBox = await page.getByRole('button', { name: 'Ask Genie' }).boundingBox();
  expect(askBox!.y + askBox!.height).toBeLessThanOrEqual(900);

  // The bill of a real cart from the real server
  const guest = await (await request.post('/api/eval/token', { data: { city: 'Bengaluru', diet: 'nonveg', allergens: [], budget: 500 } })).json();
  await request.post('/api/cart', { headers: { authorization: `Bearer ${guest.token}` }, data: { dish_id: 'D0618', quantity: 1 } });
  await page.evaluate((token) => localStorage.setItem('twiggy_guest_token', token), guest.token as string);
  await page.goto('/chat');
  await page.getByRole('button', { name: 'Preview order' }).click();
  const bill = page.getByRole('region', { name: 'Order proof receipt' });
  await expect(bill).toBeVisible();
  await expect(bill.getByText(/Bill No\. .+, valid until/)).toBeVisible();

  // Ruled columns Particulars, Qty, Rate, Amount
  for (const col of ['Particulars', 'Qty', 'Rate', 'Amount']) {
    await expect(bill.getByRole('columnheader', { name: col, exact: true })).toBeVisible();
  }

  // No invented GSTIN, phone, stamp, or signature
  const billText = await bill.innerText();
  expect(billText).not.toMatch(/gstin|phone|tel:|stamp|signature|authorised signatory/i);

  // The yes button is in view without scrolling
  await expect(page.getByRole('button', { name: /Yes, order for/ })).toBeInViewport({ ratio: 1 });
});
