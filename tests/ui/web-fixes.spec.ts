import { expect, test } from '@playwright/test';
import { setup, stream } from './helpers';

test.use({ ...setup });

test('W1: typed text stays while the guest is being made, and is sent once when Ask Genie is clicked', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  let releaseToken!: () => void;
  const tokenWait = new Promise<void>((resolve) => {
    releaseToken = resolve;
  });
  let tokenCalls = 0;
  let chatCalls = 0;
  const sentMessages: string[] = [];

  await page.route('**/api/eval/token', async (route) => {
    tokenCalls += 1;
    await tokenWait;
    return route.continue();
  });
  await page.route('**/api/chat', async (route) => {
    chatCalls += 1;
    const body = route.request().postDataJSON() as { message: string };
    sentMessages.push(body.message);
    return route.fulfill({
      headers: { 'content-type': 'text/event-stream; charset=utf-8', 'x-vercel-ai-ui-message-stream': 'v1' },
      body: stream({ type: 'text-start', id: 't' }, { type: 'text-delta', id: 't', delta: 'Here are five dishes.' }, { type: 'text-end', id: 't' }),
    });
  });

  await page.goto('/');
  await page.getByRole('button', { name: /Bengaluru/ }).click();
  const box = page.locator('textarea');
  await box.fill('something spicy under 300');
  await page.getByRole('button', { name: 'Ask Genie' }).click();
  await expect(box).toHaveValue('something spicy under 300');
  releaseToken();

  await expect(page.locator('.it')).toHaveText('Here are five dishes.');
  await page.waitForTimeout(300);
  expect(tokenCalls).toBe(1);
  expect(chatCalls).toBe(1);
  expect(sentMessages).toEqual(['something spicy under 300']);
});

test('W1b: typed text while the guest is being made stays in the box when Ask Genie was not clicked yet', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  let releaseToken!: () => void;
  const tokenWait = new Promise<void>((resolve) => {
    releaseToken = resolve;
  });
  let chatCalls = 0;

  await page.route('**/api/eval/token', async (route) => {
    await tokenWait;
    return route.continue();
  });
  await page.route('**/api/chat', async (route) => {
    chatCalls += 1;
    return route.fulfill({
      headers: { 'content-type': 'text/event-stream; charset=utf-8', 'x-vercel-ai-ui-message-stream': 'v1' },
      body: stream({ type: 'text-start', id: 't' }, { type: 'text-delta', id: 't', delta: 'Done.' }, { type: 'text-end', id: 't' }),
    });
  });

  await page.goto('/');
  const tokenDone = page.waitForResponse('**/api/eval/token');
  await page.getByRole('button', { name: /Bengaluru/ }).click();
  const box = page.locator('textarea');
  await box.fill('dosa in 30 minutes');
  releaseToken();
  await tokenDone;

  await expect(page.locator('.rule-list')).toBeVisible();
  await page.waitForTimeout(200);
  await expect(box).toHaveValue('dosa in 30 minutes');
  expect(chatCalls).toBe(0);
});
