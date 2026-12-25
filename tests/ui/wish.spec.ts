import { expect, test, type Page } from '@playwright/test';
import { replay, setup } from './helpers';

test.use(setup);
const WISH = 'something spicy, no peanuts <b>now</b>';
const link = `/order#wish=${encodeURIComponent(WISH)}`;
const counted = (page: Page) => {
  const sent: string[] = [];
  page.on('request', (request) => { if (request.url().endsWith('/api/chat')) sent.push((request.postDataJSON() as { message: string }).message); });
  return sent;
};

test('a wish from a link stands in the field as text, and only Send sends it', async ({ page }) => {
  await replay(page);
  const sent = counted(page);
  await page.goto(link);
  await expect(page.locator('textarea')).toHaveValue(WISH);
  expect(new URL(page.url()).hash).toBe('');
  await page.waitForTimeout(500);
  expect(sent).toEqual([]);
  await page.getByRole('button', { name: 'Ask Genie' }).click();
  await expect.poll(() => sent).toEqual([WISH]);
  await page.reload();
  await expect(page.locator('textarea')).toHaveValue('');
});

test('a tap on a city does not send the wish of a link', async ({ page }) => {
  const sent = counted(page);
  await page.route('**/api/chat', (route) => route.abort());
  await page.goto(link);
  await expect(page.locator('textarea')).toHaveValue(WISH);
  await page.getByRole('button', { name: /^Bengaluru / }).click();
  await expect(page.getByRole('button', { name: /^Bengaluru / })).toHaveCount(0);
  await page.waitForTimeout(700);
  expect(sent).toEqual([]);
  await expect(page.locator('textarea')).toHaveValue(WISH);
});

test('the start page and the old address lead to the order page, and keep the wish', async ({ page }) => {
  await replay(page);
  for (const address of ['/', '/chat']) {
    await page.goto(`${address}#wish=dosa`);
    await expect(page).toHaveURL(/\/order$/);
    await expect(page.locator('textarea')).toHaveValue('dosa');
  }
});
