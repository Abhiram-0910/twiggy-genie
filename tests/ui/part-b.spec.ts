import { expect, test } from '@playwright/test';
import { findCachedChromium } from './fixtures';

const executablePath = findCachedChromium();
if (executablePath) {
  test.use({ launchOptions: { executablePath } });
}

test('Part B Home shows real example Indian cash memo instead of five-claim card, with no invented fields', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');

  // Five-claim card is removed
  await expect(page.getByText('Five checks on every bill')).toHaveCount(0);

  // Example bill from our own code and real data stands in its place
  const exampleFigure = page.getByRole('figure', { name: /Example cash memo built by our code from the real dataset/i });
  await expect(exampleFigure).toBeVisible();
  await expect(exampleFigure.getByText(/Example bill from our code and real data/i)).toBeVisible();
  await expect(exampleFigure.getByText(/500 dishes checked, 5 fit/i)).toBeVisible();

  const bill = exampleFigure.getByRole('region', { name: 'Order proof receipt' });
  await expect(bill).toBeVisible();
  await expect(bill.getByText(/Example cash memo No\./i)).toBeVisible();

  // Ruled columns No., Particulars, Qty, Rate, Amount
  for (const col of ['No.', 'Particulars', 'Qty', 'Rate', 'Amount']) {
    await expect(bill.getByRole('columnheader', { name: col, exact: true })).toBeVisible();
  }

  // No invented GSTIN, phone, stamp, or signature
  const billText = await bill.innerText();
  expect(billText).not.toMatch(/gstin|phone|tel:|stamp|signature|authorised signatory/i);

  // Entire hero (headline, prompt box, Try as guest, and example bill) fits at 1440x900 without scrolling
  const billBox = await bill.boundingBox();
  expect(billBox).not.toBeNull();
  expect(billBox!.y + billBox!.height).toBeLessThanOrEqual(900);
});
