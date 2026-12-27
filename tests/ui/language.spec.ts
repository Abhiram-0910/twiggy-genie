import { expect, type Page, test } from '@playwright/test';
import { faults, inView, MESSAGES, recorded, replay, setup, shoot, stream } from './helpers';

test.use({ ...setup, viewport: { width: 1536, height: 775 } });
const LABEL = 'Language of Genie’s answers';
/** The recording has a note in words that the server no longer uses. tests/web/words.test.ts holds the notes of today. */
const OLD_NOTE = 'The same kitchen also cooks dishes with peanut. The data says nothing about traces.';
const PICK = '#answer-language-here';
const NAMES = ['Same as I speak', 'English', 'हिन्दी', 'తెలుగు', 'Hinglish'];

test('a visitor chooses, becomes a guest, signs up, and the new account has the language', async ({ page, request }) => {
  await page.goto('/order');
  const pick = page.getByLabel(LABEL);
  await expect(pick.locator('option')).toHaveText(NAMES);
  await expect(pick).toHaveValue('auto');
  await pick.selectOption('te');
  await expect(page.getByRole('button', { name: /^Bengaluru .*తెరిచిన/ })).toBeVisible();
  await page.evaluate(() => document.fonts.ready); // the letters arrive now, and the chips move
  const stored = page.waitForResponse((res) => res.url().endsWith('/api/language') && res.request().method() === 'PUT');
  await page.getByRole('button', { name: /^Bengaluru / }).click();
  expect(await (await stored).json()).toEqual({ ok: true, language: 'te' });

  await page.goto('/signup');
  await expect(page.locator('html')).toHaveAttribute('lang', 'te');
  const asked = page.getByLabel('Genie ఏ భాషలో సమాధానం ఇవ్వాలి?');
  await expect(asked).toHaveValue('te');
  await expect(asked).not.toHaveAttribute('required');
  await page.locator('#name').fill('Asha');
  await page.locator('#email').fill(`asha-${Date.now()}@example.com`);
  await page.locator('#password').fill('a-long-password-1');
  const again = page.waitForResponse((res) => res.url().endsWith('/api/language') && res.request().method() === 'PUT');
  await page.getByRole('button', { name: 'నా ఖాతా సృష్టించు' }).click();
  expect(await (await again).json()).toEqual({ ok: true, language: 'te' });
  await expect(page).toHaveURL(/\/profile$/);
  // What the server knows about the account, not what the browser remembers.
  expect(await (await page.request.get('/api/language')).json()).toEqual({ ok: true, language: 'te' });

  const inProfile = page.locator('.sheet #answer-language');
  await expect(inProfile).toHaveValue('te');
  await inProfile.selectOption('hi');
  await expect.poll(async () => (await (await page.request.get('/api/language')).json() as { language: string }).language).toBe('hi');
  await page.reload();
  await expect(page.locator('.sheet #answer-language')).toHaveValue('hi');
  await page.getByRole('button', { name: 'लॉग आउट' }).click();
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
  await expect(page.locator(PICK)).toHaveValue('te');
  await page.locator(PICK).selectOption('hi');
  await expect(page.locator('.hint')).toHaveText('భాషను భద్రపరచలేకపోయాను. మళ్లీ ప్రయత్నించండి.');
  await expect(page.locator(PICK)).toHaveValue('te');
});

for (const [width, height] of [[1536, 775], [390, 844], [844, 390], [320, 568]] as const) {
  test(`the control has room at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await replay(page, { 'GET /api/language': { ok: true, language: 'te' } });
    await page.goto('/order');
    await expect(page.locator(PICK)).toHaveValue('te');
    expect(await faults(page)).toEqual([]);
    expect(await inView(page, '#answer-language-here')).toEqual([]);
    expect(await inView(page, '.bar .live')).toEqual([]);
  });
}

/** Latin words that are left on the page, without the names and values of the data and without what the model and the user wrote, on the page or in the line for screen readers (D381). */
const english = (page: Page, names: string[]) => page.evaluate((known) => {
  const left: string[] = [];
  const walk = document.createTreeWalker(document.querySelector('.app')!, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const el = walk.currentNode.parentElement!;
    if (el.closest('.it, .vh[role=status], .me, .steps p, option, svg, [aria-hidden=true]')) continue;
    const text = known.reduce((rest, name) => rest.replaceAll(name, ' '), walk.currentNode.textContent!).replace(/ord_\S+|\d+:\d+\s?[ap]m/gi, ' ');
    if (/[A-Za-z]{2,}/.test(text)) left.push(text.trim());
  }
  return [...new Set(left)];
}, [...names, 'Twiggy', 'Genie', 'Google', 'MCP', 'Claude', 'API key']);

for (const language of ['hi', 'te'] as const) {
  test(`${language}: the order page, the bill and the placed order. Total, five checks and yes are in view at all three sizes`, async ({ page }) => {
    await replay(page, { 'GET /api/language': { ok: true, language } });
    const { restaurant, items } = recorded.cart as unknown as { restaurant: { name: string } | null; items: { name: string }[] };
    const names = [...new Set([...(JSON.stringify(recorded).match(/(?<=\\?"name\\?":\\?")[^"\\]+/g) ?? []), restaurant?.name, ...items.map(({ name }) => name), 'Bengaluru', OLD_NOTE])].filter((name) => name !== undefined).sort((a, b) => b.length - a.length);
    await page.goto('/order');
    await expect(page.locator('html')).toHaveAttribute('lang', language);
    await expect(page.locator('.rule-list li')).toHaveCount(5);
    expect(await english(page, names)).toEqual([]);
    await shoot(page, `${language}-ask`);
    await page.getByRole('textbox').fill(MESSAGES[0]!);
    await page.getByRole('textbox').press('Enter');
    await expect(page.locator('.sheet .live.ready')).toBeEnabled();
    expect(await english(page, names)).toEqual([]);
    await shoot(page, `${language}-bill`);
    for (const [width, height] of [[1536, 775], [390, 844], [844, 390]] as const) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(500);
      expect(await faults(page), `${width}x${height}`).toEqual([]);
      await expect(page.locator('.checks li')).toHaveCount(5);
      for (const part of ['.sheet .total', '.checks li', '.sheet .live']) expect(await inView(page, part), `${width}x${height}`).toEqual([]);
    }
    await page.setViewportSize({ width: 1536, height: 775 });
    await page.route('**/api/chat', (route) => route.fulfill({ headers: { 'content-type': 'text/event-stream; charset=utf-8', 'x-vercel-ai-ui-message-stream': 'v1' }, body: stream({ type: 'data-cart', data: { restaurant: null, items: [], item_count: 0, total: 0 } }, { type: 'data-order', id: 'o', data: { ...recorded.order, status: 'PLACED' } }) }));
    await page.locator('.sheet .live.ready').click();
    await expect(page.locator('.sheet .word')).toBeVisible();
    expect(await english(page, names)).toEqual([]);
    await shoot(page, `${language}-placed`);
  });
  test(`${language}: sign-up, log-in and Profile, with nothing cut and no English left`, async ({ page }) => {
    await replay(page, { 'GET /api/language': { ok: true, language } });
    for (const path of ['/signup', '/login', '/profile'] as const) {
      await page.goto(path);
      await expect(page.locator('html')).toHaveAttribute('lang', language);
      await page.waitForTimeout(600);
      expect(await english(page, ['Bengaluru', `${process.env.UI_URL ?? 'http://localhost:3000'}/mcp`]), path).toEqual([]);
      for (const [width, height] of [[1536, 775], [390, 844], [844, 390]] as const) {
        await page.setViewportSize({ width, height });
        await page.waitForTimeout(300);
        expect(await faults(page).then((all) => all.filter((fault) => !fault.startsWith('the page is'))), `${path} ${width}x${height}`).toEqual([]);
      }
      await shoot(page, `${language}${path.replace('/', '-')}`);
    }
  });
}

for (const language of ['en', 'hi', 'te'] as const) {
  test(`${language}: a new visitor can tap every city, and no text lies on another`, async ({ page }) => {
    await page.addInitScript((chosen) => localStorage.setItem('twiggy_language', chosen), language);
    for (const [width, height] of [[1536, 775], [1366, 650], [390, 844], [844, 390]] as const) {
      await page.setViewportSize({ width, height });
      await page.goto('/order');
      await expect(page.locator('.say .chip')).toHaveCount(6);
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(300);
      expect(await inView(page, '.say .chip:first-child'), `${width}x${height}`).toEqual([]);
      expect(await inView(page, '.say .live'), `${width}x${height}`).toEqual([]);
      const [stage, say] = [await page.locator('.v-ask > p').boundingBox(), await page.locator('.say').boundingBox()];
      if (stage && await page.locator('.v-ask > p').isVisible()) expect(stage.y + stage.height, `${width}x${height}`).toBeLessThanOrEqual(say!.y + 1);
      // With a long wish and the question where he is, there is the least room. A real press fails when anything lies on the button.
      await page.locator('textarea').fill("order something spicy under ₹300 that arrives in 30 minutes, no peanuts, I'm vegetarian");
      await page.locator('.say .live').click();
      await expect(page.locator('.hint')).toBeVisible();
      await page.waitForTimeout(300);
      await page.locator('.say .chip').first().click({ trial: true, timeout: 3000 });
    }
  });
}
