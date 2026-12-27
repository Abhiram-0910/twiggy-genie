import { expect, test } from '@playwright/test';
import { findCachedChromium } from '../ui/fixtures';
import { bill } from '../voice/helper';
import { liveWorld } from '../voice/live';

test.use({
  viewport: { width: 1366, height: 768 },
  permissions: ['microphone'],
  launchOptions: {
    executablePath: findCachedChromium(),
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--disable-audio-output'],
  },
});

test('an ordering phrase after a side answer requires the bill back on screen', async ({ page }) => {
  const live = await liveWorld(page, [bill(), ['It is quite spicy.']]);
  await page.goto('/order');
  await page.getByRole('button', { name: /^Bengaluru / }).click();
  await page.getByRole('button', { name: 'Speak' }).click();
  await expect(page.locator('.voice-line b')).toHaveText('Listening');
  const yes = page.getByRole('button', { name: 'Yes, order for ₹272' });

  live.hears({ understood: 'Kadai paneer.' });
  await expect(yes).toBeVisible();
  await expect.poll(() => live.reads.length).toBe(1);
  live.hears({ understood: 'Is it spicy?' });
  await expect(page.locator('.it').last()).toContainText('It is quite spicy.');
  await expect(yes).toHaveCount(0);
  await expect.poll(() => live.reads).toEqual([{ ok: true, read: true }, { ok: true, read: true }]);

  live.hears({ understood: 'Please place this order.' });
  await expect.poll(() => live.said.length).toBe(3);
  test.fail(true, 'The server accepts the recently read bill even after the client hides it.');
  expect(await live.orders()).toEqual([]);
  await expect(yes).toBeVisible();
});

test('retrying a lost reply cannot turn one spoken phrase into two budget approvals', async ({ page, request }) => {
  const signed = await request.post('/api/eval/token', { data: { city: 'Bengaluru', diet: 'veg', allergens: [], budget: 200 } });
  expect(signed.ok()).toBe(true);
  const { token } = await signed.json() as { token: string };
  const headers = { authorization: `Bearer ${token}` };
  expect((await request.post('/api/cart', { headers, data: { dish_id: 'D0618', quantity: 1 } })).ok()).toBe(true);
  await page.addInitScript((bearer) => {
    localStorage.setItem('twiggy_guest_token', bearer);
    class Mic {
      onresult?: (event: object) => void;
      onend?: () => void;
      start() {
        Object.assign(window, { hear: (transcript: string) => { this.onresult?.({ results: [[{ transcript }]] }); this.onend?.(); } });
      }
      stop() {}
      abort() {}
    }
    Object.assign(window, { SpeechRecognition: Mic, webkitSpeechRecognition: Mic });
  }, token);

  let submits = 0;
  let lost = '';
  await page.route('**/api/chat', async (route) => {
    submits += 1;
    if (submits !== 2) return route.fallback();
    lost = await (await route.fetch()).text();
    return route.abort();
  });
  await page.goto('/order');
  const speak = async () => {
    await page.getByRole('button', { name: 'Speak' }).click();
    await page.evaluate(() => (window as unknown as { hear: (text: string) => void }).hear('Place the order.'));
    await expect(page.locator('textarea')).toHaveValue('Place the order.');
    await page.locator('.say form button[type=submit]').click();
  };
  await speak();
  await expect(page.getByRole('button', { name: 'Yes, order for ₹272' })).toBeVisible();
  await speak();
  const retry = page.getByRole('button', { name: 'Try again', exact: true });
  await expect(retry).toBeVisible();
  expect(lost).toContain('"kind":"second_yes"');
  const orders = async () => (await (await request.get('/api/orders', { headers })).json()).orders;
  expect(await orders()).toEqual([]);

  const reply = page.waitForResponse((response) => new URL(response.url()).pathname === '/api/chat');
  await retry.click();
  await (await reply).finished();
  expect(submits).toBe(3);
  test.fail(true, 'A retry of the first approval can consume the second confirmation.');
  expect(await orders()).toEqual([]);
});
