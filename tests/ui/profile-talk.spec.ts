import { expect, type Page, test } from '@playwright/test';
import { setup } from './helpers';

test.use({ ...setup, viewport: { width: 1366, height: 768 } });
/** Nothing is replayed here: the page, the chat and the database are the real ones. A change of the profile needs no model. */
async function say(page: Page, words: string) {
  await page.getByRole('textbox').fill(words);
  await page.getByRole('textbox').press('Enter');
}
const toProfile = (page: Page) => page.getByRole('link', { name: 'Profile' }).first().click();

test('D327: the profile changes by a typed sentence, on Order and on Profile at once, and in both tabs after a reload', async ({ page, context }) => {
  await page.goto('/order');
  await page.getByRole('button', { name: /^Bengaluru / }).click();
  await expect(page.getByRole('button', { name: /^Bengaluru / })).toHaveCount(0);
  const other = await context.newPage();
  await other.goto('/profile');
  await expect(other.locator('#city')).toHaveValue('Bengaluru');

  await say(page, 'Change my city to Hyderabad, set my budget to 700 and add peanuts to my allergies');
  await expect(page.locator('.it')).toContainText('City: Hyderabad instead of Bengaluru');
  await expect(page.locator('.it')).toContainText('Foods to avoid: peanut instead of none');
  await toProfile(page);
  await expect(page.locator('#city')).toHaveValue('Hyderabad');
  await expect(page.locator('#budget')).toHaveValue('700');
  await page.getByRole('link', { name: 'Order', exact: true }).first().click();
  await expect(page).toHaveURL(/\/order$/);
  await expect(page.locator('#city')).toHaveCount(0);
  await say(page, 'Remove peanuts from my allergies and remove my budget');
  await expect(page.getByRole('button', { name: 'Yes', exact: true })).toBeVisible();
  await expect(page.locator('.it').last()).toContainText('Budget: none instead of ₹700');
  await page.getByRole('button', { name: 'Yes', exact: true }).click();
  await expect(page.locator('.it').last()).toContainText('Saved in your profile');
  await toProfile(page);
  await expect(page.locator('#budget')).toHaveValue('');
  for (const tab of [page, other]) {
    await tab.reload();
    await expect(tab.locator('#city')).toHaveValue('Hyderabad');
    await expect(tab.locator('#budget')).toHaveValue('');
  }
});

test('D327: "show the page in Telugu" turns the page, and the answer says so', async ({ page }) => {
  await page.goto('/order');
  await page.getByRole('button', { name: /^Bengaluru / }).click();
  await expect(page.getByRole('button', { name: /^Bengaluru / })).toHaveCount(0);
  await say(page, 'Speak to me in Telugu from now on and show the page in Telugu');
  await expect(page.locator('.it')).toContainText('పేజీ కూడా తెలుగులో ఉంటుంది');
  await expect(page.locator('html')).toHaveAttribute('lang', 'te');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'te');
});
