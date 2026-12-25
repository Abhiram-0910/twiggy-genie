import { expect, type Page, test } from '@playwright/test';
import { faults, inView, MESSAGES, replay, setup } from './helpers';

// Every window shape of the brief. The chat is a recording of our own server, all other pages run on the real one.
test.use(setup);
test.describe.configure({ mode: 'parallel' });

const SIZES = [
  [1920, 960], [1536, 775], [1366, 650], [1024, 768], [2560, 1080], [1080, 1920], [768, 1024], [600, 600], [844, 390], [390, 844], [360, 640], [320, 568], [390, 500],
] as const;
const state = (page: Page) => page.locator('.app').getAttribute('data-s');

/** Total, five checks and yes stay in the window, whatever else has to go. */
async function billIsWhole(page: Page) {
  await expect(page.locator('.checks li')).toHaveCount(5);
  await page.waitForTimeout(450); // the light runs up the sheet
  const missing = (await Promise.all(['.total', '.checks li', '.sheet .foot .live'].map((part) => inView(page, part)))).flat();
  expect(missing).toEqual([]);
}

for (const [width, height] of SIZES) {
  test(`order page at ${width} x ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await replay(page);
    await page.goto('/order');
    await expect(page.locator('h1')).toBeVisible();
    expect(await faults(page)).toEqual([]);
    for (const [i, message] of MESSAGES.entries()) {
      await page.locator('textarea').fill(message);
      await page.locator('.say form button[type=submit]').click();
      await expect(page.locator('.me')).toContainText(message.slice(0, 12));
      await expect(page.locator('.sheet .foot .live.ready')).toBeEnabled();
      expect(await state(page), `after message ${i + 1}`).toBe('fit');
      await billIsWhole(page);
      expect(await faults(page), `after message ${i + 1}`).toEqual([]);
    }
    // As recorded: one more by hand, a new bill at once, then the yes.
    await page.locator('.sheet [aria-label^="One more"]').first().click();
    await expect(page.locator('.sheet .foot .live.ready')).toBeEnabled();
    await billIsWhole(page);
    await page.locator('.sheet .foot .live').click();
    await expect.poll(() => state(page)).toBe('placed');
    await page.waitForTimeout(800); // the letters of the status turn over
    expect(await faults(page), 'after the yes').toEqual([]);
    expect(await inView(page, '.word')).toEqual([]);
  });

  test(`the other pages at ${width} x ${height}`, async ({ page, request }) => {
    const { token } = await (await request.post('/api/eval/token', { data: { city: 'Pune', diet: 'veg', allergens: ['dairy'], budget: 400 } })).json() as { token: string };
    await page.addInitScript((key) => localStorage.setItem('twiggy_guest_token', key), token);
    await page.setViewportSize({ width, height });
    for (const [address, ready] of [
      ['/browse', '.pick-row'], ['/browse?place=R099', '.sheet .d, .sheet .notice'], ['/group', '.steps-list'], ['/orders', 'h1'], ['/profile', '#budget'], ['/login', '#email'], ['/signup', '#name'], ['/nowhere', 'h1'],
    ] as const) {
      await page.goto(address);
      await page.locator(ready).first().waitFor({ state: 'attached' });
      await page.waitForTimeout(300);
      expect(await faults(page), address).toEqual([]);
    }
  });
}
