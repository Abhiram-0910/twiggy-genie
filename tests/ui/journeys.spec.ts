import { expect, type Page, test } from '@playwright/test';
import { faults, setup } from './helpers';

// The real server with its own local database. Only the model is not needed: everything here is done by hand.
test.use({ ...setup, viewport: { width: 1366, height: 768 } });
test.describe.configure({ mode: 'parallel' });
const password = 'a long password';
const sheet = (page: Page) => page.locator('.sheet');
const bill = (page: Page) => sheet(page).getByRole('button', { name: /^Yes, order for/ });

/** A tap on a city makes a guest, and the page then knows them. */
async function pickCity(page: Page) {
  await page.locator('.chips .chip').first().click();
  await expect(page.getByText('You are a guest').first()).toBeVisible();
}

test('a new account from sign up to the second order', async ({ page }) => {
  test.setTimeout(120_000); // the kitchen accepts an order after one minute
  const email = `journey-${Date.now()}@example.com`;
  await page.goto('/signup');
  await page.getByLabel('Your name').fill('Ada');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Create my account' }).click();

  // Profile: saved on the server, and still there after a new visit
  await page.waitForURL('**/profile');
  await page.getByLabel('City').selectOption({ index: 1 });
  await page.getByRole('button', { name: /^Veg \d/ }).click();
  await page.getByRole('button', { name: /^Peanut/ }).click();
  await page.getByLabel('Anything else you avoid').fill('mustard');
  await page.getByLabel('Address').fill('4 Test Street');
  await page.getByLabel(/Ask me again above/).fill('300');
  await page.getByRole('button', { name: 'Save my rules' }).click();
  await expect(page.getByText(/^Saved at/)).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Address')).toHaveValue('4 Test Street');
  await expect(page.getByRole('button', { name: /^Peanut/ })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByLabel('Anything else you avoid')).toHaveValue('mustard');

  // A key for another assistant: shown once, listed, and ended one by one
  await page.getByRole('button', { name: 'Make a key' }).click();
  await expect(page.getByText('I show this key only now')).toBeVisible();
  await page.getByRole('button', { name: 'Make another key' }).click();
  await expect(page.locator('.keys li')).toHaveCount(2);
  await page.getByRole('button', { name: 'End this key' }).first().click();
  await expect(page.locator('.keys li')).toHaveCount(1);
  await page.getByRole('button', { name: 'Make a key' }).click();
  await page.getByRole('button', { name: 'End all keys' }).click();
  await expect(page.getByText('2 keys ended')).toBeVisible();

  // By hand: a dish, the bill, more of it until the budget is passed
  await page.getByRole('link', { name: 'Browse' }).click();
  await page.getByRole('button', { name: 'Open now' }).click();
  await sheet(page).getByRole('button', { name: /^Add / }).first().click();
  await sheet(page).getByRole('button', { name: 'Show the bill' }).click();
  await expect(bill(page)).toBeVisible();
  for (let i = 0; i < 6 && !(await sheet(page).locator('.checks li.hot').count()); i += 1) {
    await sheet(page).getByRole('button', { name: /^One more/ }).click();
    await expect(bill(page)).toBeEnabled();
    await page.waitForTimeout(200);
  }
  await bill(page).click();
  await sheet(page).getByRole('button', { name: 'Order anyway' }).click();
  await expect(sheet(page).locator('.word')).toBeVisible();

  // The status moves by the live stream, also on the page with all orders
  await page.getByRole('link', { name: 'Orders' }).click();
  await expect(page.locator('.ticket .word')).toHaveAttribute('aria-label', 'Placed');
  await expect(page.locator('.stage')).toContainText('4 Test Street');
  await expect(page.locator('.ticket .word')).not.toHaveAttribute('aria-label', 'Placed', { timeout: 75_000 });
  const cancel = page.getByRole('button', { name: 'Cancel order' });
  if (await cancel.isVisible()) {
    await cancel.click();
    await page.getByRole('button', { name: 'Yes, cancel it' }).click();
    await page.getByRole('button', { name: 'Order this again' }).click();
    await expect(bill(page)).toBeVisible();
  }

  await page.getByRole('link', { name: 'Profile' }).click();
  await page.getByRole('button', { name: 'Log out' }).click();
  await expect(page.getByRole('link', { name: /Log in/ }).first()).toBeVisible();
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill('wrong password');
  await page.getByRole('button', { name: 'Log in', exact: true }).click();
  await expect(sheet(page).getByRole('alert')).toBeVisible();
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Log in', exact: true }).click();
  // Everything is still there: the cart, the order and the rules
  await expect(sheet(page).locator('.qty')).toHaveCount(1);
  await page.getByRole('link', { name: 'Orders' }).click();
  await expect(page.locator('.stage')).toContainText('4 Test Street');
  await page.getByRole('link', { name: 'Profile' }).click();
  await expect(page.getByLabel('Anything else you avoid')).toHaveValue('mustard');
});

test('a guest starts with one tap, and the rules go into the new account', async ({ page }) => {
  await page.goto('/order');
  await page.locator('textarea').fill('no dairy, something mild');
  let sent = 0;
  await page.route('**/api/chat', (route) => {
    sent += 1;
    return route.abort();
  });
  await page.getByRole('button', { name: 'Ask Genie' }).click();
  await expect(page.getByText('where are you?')).toBeVisible();
  await page.locator('.chips .chip').first().click();
  await expect(page.getByText('The connection broke')).toBeVisible(); // the sentence was sent by itself
  expect(sent).toBe(1);
  await page.goto('/profile');
  await page.getByRole('button', { name: /^Soy/ }).click();
  await page.getByRole('button', { name: 'Save my rules' }).click();
  await expect(page.getByText(/^Saved at/)).toBeVisible();
  await page.goto('/signup');
  await expect(page.getByText('Avoid: No soy')).toBeVisible();
  await page.getByLabel('Your name').fill('Ada');
  await page.getByLabel('Email').fill(`guest-${Date.now()}@example.com`);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Create my account' }).click();
  await page.waitForURL('**/profile');
  await expect(page.getByRole('button', { name: /^Soy/ })).toHaveAttribute('aria-pressed', 'true');
});

test('host and friend: own rules, one bill by person, one yes', async ({ page, browser }) => {
  test.setTimeout(60_000);
  await page.goto('/group');
  await pickCity(page);
  // A kitchen with Jain dishes and others. The ideas on the group page change with the hour, and some kitchens have none for Jains.
  await page.goto('/browse?place=R001');
  await sheet(page).getByRole('button', { name: /^Add / }).first().click();
  await page.getByRole('link', { name: 'Group' }).click();
  await page.getByRole('button', { name: /Open the group/ }).click();
  const link = await page.locator('.code code').innerText();
  expect(link).toContain('/group#');

  const friend = await (await browser.newContext({ ...setup, viewport: { width: 390, height: 844 } })).newPage();
  await friend.goto(link);
  await friend.getByRole('button', { name: /^Jain/ }).click();
  await friend.getByLabel('Your name').fill('<b>Ravi</b>');
  await friend.getByRole('button', { name: 'Join and see the menu' }).click();
  await expect(friend.locator('.f-problem')).toBeVisible(); // a name is a name
  await friend.getByLabel('Your name').fill('రవి');
  await friend.getByRole('button', { name: 'Join and see the menu' }).click();
  await expect(friend.locator('.d').first()).toBeVisible();
  expect(await faults(friend)).toEqual([]);
  const add = friend.getByRole('button', { name: /^Add / });
  await add.first().click();
  await expect(friend.locator('.stage .qty')).toHaveCount(1);
  await expect(friend.locator('.d.no').first()).toContainText('Your own rules for this group block it');
  await expect(friend.locator('.d.no', { hasText: /profile/i })).toHaveCount(0);

  await expect(sheet(page)).toContainText('రవి', { timeout: 10_000 });
  await sheet(page).getByRole('button', { name: 'Show the bill for everyone' }).click();
  await expect(sheet(page).locator('.person')).toHaveText([/You/, /రవి/]);
  await bill(page).click();
  const twice = sheet(page).getByRole('button', { name: 'Order anyway' });
  await expect(sheet(page).locator('.word').or(twice)).toBeVisible();
  if (await twice.isVisible()) await twice.click();
  await expect(friend.getByText('has ended or been placed')).toBeVisible({ timeout: 10_000 });
  await friend.context().close();
});

test('the keyboard reaches everything, and nothing moves with reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/order');
  await pickCity(page);
  await page.keyboard.press('Tab');
  const seen = new Set<string>();
  for (let i = 0; i < 30; i += 1) {
    const at = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement;
      const { outlineStyle, boxShadow } = getComputedStyle(el);
      const field = el.closest('.field') && getComputedStyle(el.closest('.field')!).boxShadow;
      return { name: el.getAttribute('aria-label') ?? el.textContent!.trim(), marked: el === document.body || outlineStyle !== 'none' || boxShadow !== 'none' || Boolean(field && field !== 'none') };
    });
    expect(at.marked, at.name).toBe(true);
    seen.add(at.name);
    await page.keyboard.press('Tab');
  }
  for (const name of ['Order', 'Browse', 'Group', 'Orders', 'Profile', 'What do you want to eat?']) expect([...seen]).toContain(name);
  const moving = await page.evaluate(() => document.getAnimations().filter((one) => Number(one.effect?.getComputedTiming().duration) > 250).length);
  expect(moving).toBe(0);
});

test('a friend with a peanut allergy: his dishes are checked by his own rule, and his change ends the bill of the host', async ({ page, browser }) => {
  test.setTimeout(60_000);
  await page.goto('/group');
  await pickCity(page);
  await page.goto('/browse?place=R109');
  await sheet(page).getByRole('button', { name: /^Add / }).first().click();
  await page.getByRole('link', { name: 'Group' }).click();
  await page.getByRole('button', { name: /Open the group/ }).click();
  const link = await page.locator('.code code').innerText();
  const friend = await (await browser.newContext({ ...setup, viewport: { width: 390, height: 844 } })).newPage();
  await friend.goto(link);
  await friend.getByRole('button', { name: /^Peanut/ }).click();
  await friend.getByLabel('Your name').fill('Ravi');
  await friend.getByRole('button', { name: 'Join and see the menu' }).click();
  await expect(friend.locator('.d.no', { hasText: /peanut/i }).first()).toContainText('Your own rules for this group block it');
  const add = friend.getByRole('button', { name: /^Add / });
  await add.first().click();
  await expect(friend.locator('.stage .qty')).toHaveCount(1);
  await expect(sheet(page)).toContainText('Ravi', { timeout: 10_000 });
  await sheet(page).getByRole('button', { name: 'Show the bill for everyone' }).click();
  await expect(bill(page)).toBeEnabled();
  const old = await bill(page).innerText();

  await add.first().click();
  await expect(friend.locator('.stage .qty')).toHaveCount(2);
  // The page of the host learns of it by itself, and the server refuses the old yes in any case.
  const answer = page.waitForResponse((response) => response.url().endsWith('/api/orders') && response.request().method() === 'POST', { timeout: 8_000 }).then((response) => response.status(), () => 'not sent');
  await bill(page).click({ timeout: 3_000 }).catch(() => undefined);
  expect([409, 'not sent']).toContain(await answer);
  await page.getByRole('link', { name: 'Orders' }).click();
  await expect(page.locator('.ticket')).toHaveCount(0);
  await page.getByRole('link', { name: 'Group' }).click();
  await sheet(page).getByRole('button', { name: 'Show the bill for everyone' }).click();
  await expect(bill(page)).toBeEnabled();
  expect(await bill(page).innerText()).not.toBe(old);
  await friend.context().close();
});
