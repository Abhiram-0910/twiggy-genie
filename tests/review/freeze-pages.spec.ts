import { expect, test, type Page } from '@playwright/test';
import { replay, stream } from '../ui/helpers';

const turns = [
  ['Could I get Kadai Paneer, please?', 'Can I see the menu instead?'],
  ['Kadai Paneer — [Regular], please!', 'Wait — show the menu first.'],
  ['कड़ाही पनीर दीजिए।', 'पहले मेनू दिखाइए।'],
] as const;
const answer = (text: string) => ({
  headers: { 'content-type': 'text/event-stream; charset=utf-8', 'x-vercel-ai-ui-message-stream': 'v1' },
  body: stream({ type: 'text-start', id: 'answer' }, { type: 'text-delta', id: 'answer', delta: text }, { type: 'text-end', id: 'answer' }),
});

async function submit(page: Page, text: string) {
  await page.locator('textarea').fill(text);
  await page.locator('.say form button[type=submit]').click();
}

async function interruptedChat(page: Page, original: string) {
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
  await page.goto('/order');
  await submit(page, original);
  const retry = page.getByRole('button', { name: 'Try again', exact: true });
  await expect(retry).toBeVisible();
  await firstRecovery.promise;
  hold = true;
  return { sent, retry, release, checking };
}

for (const [original, next] of turns) {
  test(`two quick Try again clicks submit one retry for ${original}`, async ({ page }) => {
    const { sent, retry, release, checking } = await interruptedChat(page, original);
    try {
      await retry.dblclick();
      await checking.promise;
    } finally {
      release.resolve();
    }
    await expect(page.locator('.it')).toHaveText('Reply to the original message.');
    await page.waitForTimeout(350);
    expect(sent).toEqual([original, original]);
  });

  test(`an earlier retry does not submit stale text after ${next}`, async ({ page }) => {
    const { sent, retry, release, checking } = await interruptedChat(page, original);
    try {
      await retry.click();
      await checking.promise;
      await submit(page, next);
      await expect(page.locator('.it')).toHaveText('Reply to the new message.');
    } finally {
      release.resolve();
    }
    await page.waitForTimeout(350);
    expect.soft(sent).toEqual([original, next]);
    await expect(page.locator('.it')).toHaveText('Reply to the new message.', { timeout: 1000 });
  });
}

// D198: the page does not hear of a change in another tab, so the old button may still stand there. The server refuses it.
test('a bill by hand orders nothing after the cart changed in another tab', async ({ page, request, context }) => {
  const issued = await request.post('/api/eval/token', { data: { city: 'Bengaluru', diet: 'veg', allergens: [], budget: 1000 } });
  expect(issued.ok()).toBe(true);
  const { token } = await issued.json() as { token: string };
  const headers = { authorization: `Bearer ${token}` };
  expect((await request.post('/api/cart', { headers, data: { dish_id: 'D0618', quantity: 1 } })).ok()).toBe(true);
  await page.addInitScript((value) => localStorage.setItem('twiggy_guest_token', value), token);
  await page.goto('/order');
  await page.getByRole('button', { name: 'Show the bill', exact: true }).click();
  const yes = page.getByRole('button', { name: /^Yes, order for.*272/ });
  await expect(yes).toBeEnabled();

  const other = await context.newPage();
  await other.goto('/browse');
  expect((await request.patch('/api/cart', { headers, data: { dish_id: 'D0618', quantity: 2 } })).ok()).toBe(true);
  await page.bringToFront();
  const attempted = page.waitForResponse((res) => new URL(res.url()).pathname === '/api/orders' && res.request().method() === 'POST');
  await yes.click();
  expect(await (await attempted).json()).toMatchObject({ ok: false, refusal: { code: 'CART_CHANGED' } });
  await expect(yes).toBeHidden();
  expect(await (await request.get('/api/orders', { headers })).json()).toMatchObject({ orders: [] });
});
