import { expect, test } from '@playwright/test';
import { sentencesIn } from '../../src/agent/sentences';
import { MESSAGES, replay, setup, shoot, stream } from './helpers';

// Only pictures, for the owner: SHOTS=<folder> npx playwright test. The other files add the states that they test.
test.use({ ...setup, viewport: { width: 1536, height: 775 } });
test.describe.configure({ mode: 'parallel' });
test.skip(!process.env.SHOTS, 'only for pictures');

test('the order page from start to placed', async ({ page }) => {
  await replay(page);
  await page.goto('/order');
  await expect(page.locator('.rule-list li.on').first()).toBeVisible();
  await shoot(page, 'order-01-start');
  await page.locator('textarea').fill(MESSAGES[0]!);
  await shoot(page, 'order-02-typed');
  await page.locator('.say form button[type=submit]').click();
  for (const [i, name] of ['order-04-bill', 'order-05-two', 'order-06-swapped'].entries()) {
    await expect(page.locator('.me')).toContainText(MESSAGES[i]!.slice(0, 12));
    await expect(page.locator('.sheet .foot .live.ready')).toBeEnabled();
    await shoot(page, name);
    if (!MESSAGES[i + 1]) break;
    await page.locator('textarea').fill(MESSAGES[i + 1]!);
    await page.locator('.say form button[type=submit]').click();
  }
  await page.locator('.sheet [aria-label^="One more"]').first().click();
  await page.locator('.sheet .foot .live.ready').click();
  await expect(page.locator('.sheet .word')).toBeVisible();
  await shoot(page, 'order-08-placed');
});

/** The question of the server, in its own form. */
const ASKS = sentencesIn('English').food_question;

test('Genie at work, and a question back', async ({ page }) => {
  await replay(page, { '/api/chat': stream({ type: 'data-question', data: { kind: 'clarify', question: ASKS, options: [] } }) });
  let answer = () => {};
  await page.route('**/api/chat', async (route) => { await new Promise<void>((done) => { answer = done; }); return route.fallback(); });
  await page.goto('/order');
  await page.locator('textarea').fill('something nice');
  await page.locator('.say form button[type=submit]').click();
  await expect(page.locator('.app')).toHaveAttribute('data-s', 'work');
  await shoot(page, 'order-03-work');
  answer();
  await expect(page.locator('.talk')).toContainText(ASKS);
  await shoot(page, 'order-19-question');
});

test('the other pages', async ({ page, browser, request }) => {
  test.setTimeout(90_000);
  await page.goto('/order');
  await expect(page.locator('.chips .chip').first()).toBeVisible();
  await shoot(page, 'order-00-new-visitor');
  for (const path of ['login', 'signup', 'nowhere']) {
    await page.goto(`/${path}`);
    await shoot(page, path === 'nowhere' ? 'unknown-address' : path);
  }
  const { token } = await (await request.post('/api/eval/token', { data: { city: 'Pune', diet: 'veg', allergens: ['dairy'], budget: 400 } })).json() as { token: string };
  await page.evaluate((key) => localStorage.setItem('twiggy_guest_token', key), token);
  await page.goto('/orders');
  await expect(page.locator('h1')).toBeVisible();
  await shoot(page, 'orders-empty');
  await page.goto('/profile');
  await expect(page.locator('#budget')).toBeVisible();
  await shoot(page, 'profile');
  await page.goto('/browse');
  await expect(page.locator('.pick-row').first()).toBeVisible();
  await shoot(page, 'browse');
  await page.getByRole('button', { name: 'Open now' }).click();
  await page.locator('.sheet').getByRole('button', { name: /^Add / }).first().click();
  await expect(page.locator('.sheet .qty').first()).toBeVisible();
  await shoot(page, 'browse-menu');
  await page.goto('/group');
  await page.getByRole('button', { name: /Open the group/ }).click();
  await expect(page.locator('.code code')).toBeVisible();
  const friend = await (await browser.newContext(setup)).newPage();
  await friend.goto(await page.locator('.code code').innerText());
  await friend.getByLabel('Your name').fill('Ada');
  await shoot(friend, 'group-friend-joins');
  await friend.getByRole('button', { name: 'Join and see the menu' }).click();
  await friend.getByRole('button', { name: /^Add / }).first().click();
  await expect(friend.locator('.stage .qty')).toHaveCount(1);
  await shoot(friend, 'group-friend-menu');
  await expect(page.locator('.sheet')).toContainText('Ada', { timeout: 10_000 });
  await shoot(page, 'group-host');
  await page.locator('.sheet').getByRole('button', { name: 'Show the bill for everyone' }).click();
  await page.locator('.sheet').getByRole('button', { name: /^Yes, order for/ }).click();
  const twice = page.locator('.sheet').getByRole('button', { name: 'Order anyway' });
  await expect(page.locator('.sheet .word').or(twice)).toBeVisible();
  if (await twice.isVisible()) await twice.click();
  await expect(page.locator('.sheet .word')).toBeVisible();
  await page.goto('/orders');
  await expect(page.locator('.ticket')).toBeVisible();
  await shoot(page, 'orders');
  await friend.context().close();
});
