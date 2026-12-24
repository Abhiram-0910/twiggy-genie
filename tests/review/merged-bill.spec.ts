import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { dishById } from '../ui/fixtures';

const dish = dishById('D0618');

async function previewOne(page: Page, request: APIRequestContext) {
  const issued = await request.post('/api/eval/token', {
    data: { city: 'Bengaluru', diet: 'veg', allergens: [], budget: 500 },
  });
  expect(issued.status()).toBe(200);
  const { token } = await issued.json() as { token: string };
  const added = await request.post('/api/cart', {
    headers: { authorization: `Bearer ${token}` },
    data: { dish_id: dish.id, quantity: 1 },
  });
  expect(added.status()).toBe(200);
  await page.addInitScript((value) => localStorage.setItem('twiggy_guest_token', value), token);
  await page.goto('/');
  await page.getByRole('button', { name: 'Show the bill', exact: true }).click();
  const yes = page.getByRole('button', { name: /^Yes, order for/ });
  await expect(yes).toBeEnabled();
  return yes;
}

test('revokes the manual bill when a chat turn adds a food restriction', async ({ page, request }) => {
  expect(dish.allergens).toContain('dairy');
  const yes = await previewOne(page, request);
  const reply = page.waitForResponse((response) => new URL(response.url()).pathname === '/api/chat');
  await page.locator('textarea').fill('I am allergic to dairy.');
  await page.locator('.say form button[type=submit]').click();
  const response = await reply;
  expect(await response.finished()).toBeNull();
  expect(await response.text()).toMatch(/"allergens":\["dairy"\]/);
  await expect.soft(yes).toBeHidden();
  if (await yes.count()) {
    const ordered = page.waitForResponse((answer) => new URL(answer.url()).pathname === '/api/orders' && answer.request().method() === 'POST');
    await yes.click();
    const placed = (await (await ordered).json()) as { ok: boolean; total?: number };
    expect(placed.ok, `approval of the pre-allergy bill returned total ${placed.total}`).toBe(false);
  }
});

// Open, STATE.md bugs: the new total stands beside the old checks, dimmed and without a yes, until the new bill is there.
test.fail('a pending preview never pairs a new total with the previous total check', async ({ page, request }) => {
  await previewOne(page, request);
  const release = Promise.withResolvers<void>();
  await page.route('**/api/orders/preview', async (route) => {
    await release.promise;
    await route.continue();
  });
  try {
    const sent = page.waitForRequest((request) => new URL(request.url()).pathname === '/api/orders/preview');
    await page.getByRole('button', { name: `One more ${dish.name}`, exact: true }).click();
    await sent;
    await expect(page.getByRole('button', { name: 'Checking the new bill', exact: true })).toBeVisible();
    const body = page.locator('.bill-body');
    const total = await body.locator('.total').innerText();
    if (total.includes('544')) await expect(body.locator('.checks')).not.toContainText('₹272');
  } finally {
    release.resolve();
  }
});
