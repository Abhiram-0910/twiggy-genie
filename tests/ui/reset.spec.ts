import { expect, test } from '@playwright/test';
import { faults, inView, setup, shoot } from './helpers';

// The server must run with MAIL_USER and MAIL_APP_PASSWORD, any words will do: no mail is sent, the answers come from here.
test.use({ ...setup, viewport: { width: 1536, height: 775 } });
// Without this the three journeys below only say that a link was not found.
test.beforeEach(async ({ request }) => {
  expect((await request.get('/forgot')).status(), 'the server under test runs without mail settings: start it with MAIL_USER=x MAIL_APP_PASSWORD=x, see "Tests" in README.md').toBe(200);
});
const SIZES = [[1536, 775], [390, 844], [844, 390], [320, 568]] as const;

for (const language of ['en', 'hi', 'te'] as const) {
  test(`${language}: from the log-in page to the link, and the same sentence for every address`, async ({ page }) => {
    await page.addInitScript((chosen) => localStorage.setItem('twiggy_language', chosen), language);
    const bodies: string[] = [];
    await page.route('**/api/auth/request-password-reset', (route) => { bodies.push(route.request().postData()!); return route.fulfill({ json: { status: true } }); });
    for (const [width, height] of SIZES) {
      await page.setViewportSize({ width, height });
      await page.goto('/login');
      await page.waitForTimeout(300);
      expect(await faults(page).then((all) => all.filter((fault) => !fault.startsWith('the page is'))), `${width}x${height}`).toEqual([]);
    }
    await page.locator('a.forgot').click();
    await expect(page).toHaveURL(/\/forgot$/);
    await page.locator('#email').fill('nobody@mail.example.com');
    for (const [width, height] of SIZES) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(300);
      expect(await faults(page).then((all) => all.filter((fault) => !fault.startsWith('the page is'))), `${width}x${height}`).toEqual([]);
      if (width > 320) expect(await inView(page, 'button[type=submit]'), `${width}x${height}`).toEqual([]);
    }
    await shoot(page, `reset-ask-${language}`);
    await page.locator('button[type=submit]').click();
    await expect(page.locator('.sheet [role=status]')).toBeVisible();
    expect(bodies).toEqual([JSON.stringify({ email: 'nobody@mail.example.com' })]);
    if (language === 'en') await expect(page.locator('.sheet')).toContainText('If this address has an account, a link is on its way. It works once, for 30 minutes.');
    await shoot(page, `reset-asked-${language}`);
  });
}

test('the link: the token leaves the address at once, and the page says what ends', async ({ page }) => {
  const sent: unknown[] = [];
  await page.route('**/api/auth/reset-password', (route) => { sent.push(route.request().postDataJSON()); return route.fulfill({ json: { status: true } }); });
  await page.goto('/reset#token=abc123');
  await expect(page).toHaveURL(/\/reset$/);
  await expect(page.locator('.stage')).toContainText('you are logged out everywhere, and all your keys for other assistants end');
  await page.locator('#password').fill('a brand new one');
  await page.getByRole('button', { name: 'Save the new password' }).click();
  await expect(page.getByRole('heading', { name: 'Your new password is set' })).toBeVisible();
  expect(sent).toEqual([{ newPassword: 'a brand new one', token: 'abc123' }]);
  await shoot(page, 'reset-done');
});

test('a used link, an old one and none at all lead to a new one', async ({ page }) => {
  await page.goto('/reset#token=abc123'); // the real server does not know it
  await page.locator('#password').fill('a brand new one');
  await page.getByRole('button', { name: 'Save the new password' }).click();
  await expect(page.getByRole('heading', { name: 'This link no longer works' })).toBeVisible();
  await page.goto('/login');
  await page.goto('/reset');
  await page.getByRole('link', { name: 'Send me a new link' }).click();
  await expect(page).toHaveURL(/\/forgot$/);
});

test('a lost answer names what to try first', async ({ page }) => {
  await page.route('**/api/auth/reset-password', (route) => route.abort());
  await page.goto('/reset#token=abc123');
  await page.locator('#password').fill('a brand new one');
  await page.getByRole('button', { name: 'Save the new password' }).click();
  await expect(page.locator('.f-problem')).toContainText('Try to log in with the new password');
  await expect(page.getByRole('button', { name: 'Save the new password' })).toBeEnabled();
});

for (const who of ['a guest', 'a login'] as const) {
  test(`the link works in a browser that has ${who}, and says at the end that it did`, async ({ page }) => {
    // The page learns who it is after its first picture, and is built anew then.
    if (who === 'a guest') await page.addInitScript(() => localStorage.setItem('twiggy_guest_token', 'guest-of-this-browser'));
    else {
      await page.addInitScript(() => localStorage.removeItem('twiggy_guest_token'));
      await page.route('**/api/auth/get-session*', async (route) => {
        await new Promise((resolve) => setTimeout(resolve, 400));
        return route.fulfill({ json: { user: { id: 'u-reset', name: 'Asha', email: 'asha@mail.example.com' }, session: { id: 's-reset', userId: 'u-reset', expiresAt: '2099-01-01T00:00:00Z' } } });
      });
    }
    const sent: unknown[] = [];
    await page.route('**/api/auth/reset-password', (route) => { sent.push(route.request().postDataJSON()); return route.fulfill({ json: { status: true } }); });
    await page.goto('/reset#token=abc123');
    await page.waitForTimeout(1_000);
    await expect(page).toHaveURL(/\/reset$/);
    await page.locator('#password').fill('a brand new one');
    await page.getByRole('button', { name: 'Save the new password' }).click();
    await expect(page.getByRole('heading', { name: 'Your new password is set' })).toBeVisible();
    expect(sent).toEqual([{ newPassword: 'a brand new one', token: 'abc123' }]);
  });
}
