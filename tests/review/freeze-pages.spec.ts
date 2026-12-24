import { expect, test, type Page } from '@playwright/test';
import { replay, stream } from '../ui/helpers';

const original = 'Kadai Paneer, please.';
const next = 'Tell me about Dosa Co 25.';
const answer = (text: string) => ({
  headers: { 'content-type': 'text/event-stream; charset=utf-8', 'x-vercel-ai-ui-message-stream': 'v1' },
  body: stream({ type: 'text-start', id: 'answer' }, { type: 'text-delta', id: 'answer', delta: text }, { type: 'text-end', id: 'answer' }),
});

async function submit(page: Page, text: string) {
  await page.locator('textarea').fill(text);
  await page.locator('.say form button[type=submit]').click();
}

async function interruptedChat(page: Page) {
  await replay(page);
  const release = Promise.withResolvers<void>();
  const checking = Promise.withResolvers<void>();
  const firstRecovery = Promise.withResolvers<void>();
  const sent: string[] = [];
  let hold = false;
  let failed = false;
  await page.route('**/api/orders', async (route) => {
    if (failed) firstRecovery.resolve();
    if (hold) {
      checking.resolve();
      await release.promise;
    }
    return route.fulfill({ json: { ok: true, orders: [] } });
  });
  await page.route('**/api/chat', async (route) => {
    const { message } = route.request().postDataJSON() as { message: string };
    sent.push(message);
    if (sent.length === 1) {
      failed = true;
      return route.abort();
    }
    return route.fulfill(answer(message === original ? 'Reply to the original message.' : 'Reply to the new message.'));
  });
  await page.goto('/');
  await submit(page, original);
  const retry = page.getByRole('button', { name: 'Try again', exact: true });
  await expect(retry).toBeVisible();
  await firstRecovery.promise;
  hold = true;
  return { sent, retry, release, checking };
}

test('two quick Try again clicks submit one retry', async ({ page }) => {
  const { sent, retry, release, checking } = await interruptedChat(page);
  try {
    await retry.dblclick();
    await checking.promise;
  } finally {
    release.resolve();
  }
  await expect(page.locator('.it')).toHaveText('Reply to the original message.');
  await page.waitForTimeout(350);
  test.fail();
  expect(sent).toEqual([original, original]);
});

test('an earlier retry does not submit stale text after the user sends a new message', async ({ page }) => {
  const { sent, retry, release, checking } = await interruptedChat(page);
  try {
    await retry.click();
    await checking.promise;
    await submit(page, next);
    await expect(page.locator('.it')).toHaveText('Reply to the new message.');
  } finally {
    release.resolve();
  }
  await page.waitForTimeout(350);
  test.fail();
  expect.soft(sent).toEqual([original, next]);
  await expect(page.locator('.it')).toHaveText('Reply to the new message.', { timeout: 1000 });
});

test('an external cart edit retires a manual bill when the diner returns to its tab', async ({ page, request, context }) => {
  const issued = await request.post('/api/eval/token', { data: { city: 'Bengaluru', diet: 'veg', allergens: [], budget: 1000 } });
  expect(issued.ok()).toBe(true);
  const { token } = await issued.json() as { token: string };
  const headers = { authorization: `Bearer ${token}` };
  expect((await request.post('/api/cart', { headers, data: { dish_id: 'D0618', quantity: 1 } })).ok()).toBe(true);
  await page.addInitScript((value) => localStorage.setItem('twiggy_guest_token', value), token);
  await page.goto('/');
  await page.getByRole('button', { name: 'Show the bill', exact: true }).click();
  const yes = page.getByRole('button', { name: /^Yes, order for.*272/ });
  await expect(yes).toBeEnabled();

  const other = await context.newPage();
  await other.goto('/browse');
  expect((await request.patch('/api/cart', { headers, data: { dish_id: 'D0618', quantity: 2 } })).ok()).toBe(true);
  await page.bringToFront();
  const staleButton = await yes.isVisible();
  if (staleButton) {
    const attempted = page.waitForResponse((res) => new URL(res.url()).pathname === '/api/orders' && res.request().method() === 'POST');
    await yes.click();
    expect(await (await attempted).json()).toMatchObject({ ok: false, refusal: { code: 'CART_CHANGED' } });
  }
  expect(await (await request.get('/api/orders', { headers })).json()).toMatchObject({ orders: [] });
  test.fail();
  expect(staleButton).toBe(false);
});
