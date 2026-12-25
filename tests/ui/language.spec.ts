import { expect, test } from '@playwright/test';
import { faults, inView, replay, setup, stream } from './helpers';

test.use({ ...setup, viewport: { width: 1536, height: 775 } });
const LABEL = 'Language of Genie’s answers';
const NAMES = ['Same as I speak', 'English', 'हिन्दी', 'తెలుగు', 'Hinglish'];

test('a visitor chooses, becomes a guest, signs up, and the new account has the language', async ({ page, request }) => {
  await page.goto('/order');
  const pick = page.getByLabel(LABEL);
  await expect(pick.locator('option')).toHaveText(NAMES);
  await expect(pick).toHaveValue('auto');
  await pick.selectOption('te');
  const stored = page.waitForResponse((res) => res.url().endsWith('/api/language') && res.request().method() === 'PUT');
  await page.getByRole('button', { name: /^Bengaluru / }).click();
  expect(await (await stored).json()).toEqual({ ok: true, language: 'te' });

  await page.goto('/signup');
  const asked = page.getByLabel('Which language should Genie answer in?');
  await expect(asked).toHaveValue('te');
  await expect(asked).not.toHaveAttribute('required');
  await page.getByLabel('Your name').fill('Asha');
  await page.getByLabel('Email').fill(`asha-${Date.now()}@example.com`);
  await page.getByLabel('Password').fill('a-long-password-1');
  const again = page.waitForResponse((res) => res.url().endsWith('/api/language') && res.request().method() === 'PUT');
  await page.getByRole('button', { name: 'Create my account' }).click();
  expect(await (await again).json()).toEqual({ ok: true, language: 'te' });
  await expect(page).toHaveURL(/\/profile$/);
  // What the server knows about the account, not what the browser remembers.
  expect(await (await page.request.get('/api/language')).json()).toEqual({ ok: true, language: 'te' });

  const inProfile = page.getByLabel('Genie answers in');
  await expect(inProfile).toHaveValue('te');
  await inProfile.selectOption('hi');
  await expect.poll(async () => (await (await page.request.get('/api/language')).json() as { language: string }).language).toBe('hi');
  await page.reload();
  await expect(page.getByLabel('Genie answers in')).toHaveValue('hi');
  await page.getByRole('button', { name: 'Log out' }).click();
  await expect(page).toHaveURL(/\/order$/);
  await expect(page.getByLabel(LABEL), 'the next person starts without it').toHaveValue('auto');
  expect((await request.get('/api/language')).status()).toBe(401);
});

test('Genie changed it in the chat, so the control shows it. A choice that is not stored goes back', async ({ page }) => {
  await replay(page, {
    'GET /api/language': { ok: true, language: 'auto' },
    'POST /api/chat': stream({ type: 'data-language', data: 'te' as never }, { type: 'text-start', id: 'a' }, { type: 'text-delta', id: 'a', delta: 'ఇక నుంచి తెలుగులో సమాధానం ఇస్తాను.' }, { type: 'text-end', id: 'a' }),
    'PUT /api/language': null,
  });
  await page.goto('/order');
  await page.getByRole('textbox').fill('Reply in Telugu');
  await page.getByRole('textbox').press('Enter');
  await expect(page.locator('.it')).toHaveText('ఇక నుంచి తెలుగులో సమాధానం ఇస్తాను.');
  await expect(page.getByLabel(LABEL)).toHaveValue('te');
  await page.getByLabel(LABEL).selectOption('hi');
  await expect(page.locator('.hint')).toHaveText('I could not store the language. Please try again.');
  await expect(page.getByLabel(LABEL)).toHaveValue('te');
});

for (const [width, height] of [[1536, 775], [390, 844], [844, 390], [320, 568]] as const) {
  test(`the control has room at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await replay(page, { 'GET /api/language': { ok: true, language: 'te' } });
    await page.goto('/order');
    await expect(page.getByLabel(LABEL)).toHaveValue('te');
    expect(await faults(page)).toEqual([]);
    expect(await inView(page, '#answer-language-here')).toEqual([]);
    expect(await inView(page, '.bar .live')).toEqual([]);
  });
}
