import fs from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { findCachedChromium } from './fixtures';

// The page exists only in development: npm run dev, then UI_URL=http://localhost:<port> npx playwright test design-lab
// SHOTS=<folder> also saves a picture of every state.
test.use({ launchOptions: { executablePath: findCachedChromium() }, timezoneId: 'Asia/Kolkata' });
test.describe.configure({ mode: 'parallel' });
test.beforeEach(async ({ request }) => {
  test.skip((await request.get('/design-lab')).status() === 404, 'the lab is not part of a production build');
});

type Recording = Record<'cart' | 'profile' | 'suggestions' | 'group' | 'patch' | 'preview' | 'order', object> & { chat: string[] };
const recorded = JSON.parse(fs.readFileSync('tests/ui/lab-recording.json', 'utf8')) as Recording;
const DIRECTIONS = ['express', 'table', 'ledger'] as const;
const WIDTHS = [[1440, 900], [1024, 768], [768, 1024], [390, 844], [360, 740]] as const;
const MESSAGES = ['make it two', 'swap it for something else under 200'];
const YES = ['Yes, order for ₹272', 'Yes, order for ₹544', 'Yes, order for ₹184'];

/** Bills run out after ten minutes, so a recorded one gets a new end. Nothing else is changed. */
const alive = (body: string) => body.replace(/"expires_at":"[^"]+"/g, `"expires_at":"${new Date(Date.now() + 600_000).toISOString()}"`);

async function replay(page: Page) {
  let message = 0;
  await page.route('**/api/**', (route) => {
    const { pathname } = new URL(route.request().url());
    const json = (data: object) => route.fulfill({ json: JSON.parse(alive(JSON.stringify(data))) as object });
    if (pathname === '/api/eval/token') return json({ token: 'recorded' });
    if (pathname === '/api/chat') {
      return route.fulfill({
        headers: { 'content-type': 'text/event-stream; charset=utf-8', 'x-vercel-ai-ui-message-stream': 'v1' },
        body: alive(recorded.chat[message++]!),
      });
    }
    if (pathname === '/api/orders/preview') return json(recorded.preview);
    if (pathname.endsWith('/stream')) {
      const next = { ...recorded.order, status: 'PREPARING', next_status: 'OUT_FOR_DELIVERY', seconds_to_next: 60, can_cancel: false };
      return route.fulfill({ headers: { 'content-type': 'text/event-stream' }, body: `data: ${JSON.stringify(next)}\n\n` });
    }
    if (pathname.endsWith('/bill')) return json({ ok: true, people: [] });
    if (pathname === '/api/orders') return json(recorded.order);
    if (pathname === '/api/cart') return json(route.request().method() === 'PATCH' ? recorded.patch : recorded.cart);
    if (pathname === '/api/profile') return json(recorded.profile);
    if (pathname === '/api/suggestions') return json(recorded.suggestions);
    if (pathname === '/api/group') return json(recorded.group);
    return route.abort();
  });
}

/** What the brief forbids: scrolling sideways, cut text, text under 14 px, controls under 48 px. */
async function faults(page: Page) {
  return page.evaluate(() => {
    const found: string[] = [];
    const wide = document.documentElement.clientWidth;
    if (document.documentElement.scrollWidth > wide) found.push(`page is ${document.documentElement.scrollWidth} wide`);
    const seen = (el: Element) => !el.closest('.sr-only, nextjs-portal, [data-sonner-toaster]')
      && el.getBoundingClientRect().width > 1 // a box of one pixel holds text for screen readers only
      && getComputedStyle(el).visibility !== 'hidden';
    for (const el of document.querySelectorAll('body *')) {
      if (!seen(el)) continue;
      const own = [...el.childNodes].some((node) => node.nodeType === 3 && node.textContent!.trim());
      const { left, right, height } = el.getBoundingClientRect();
      const name = `${el.tagName.toLowerCase()} "${el.textContent!.trim().slice(0, 40)}"`;
      const style = getComputedStyle(el);
      if (own && parseFloat(style.fontSize) < 14) found.push(`${name} has ${style.fontSize}`);
      if (own && (left < -1 || right > wide + 1)) found.push(`${name} leaves the page`);
      if (own && el.scrollWidth > el.clientWidth + 1 && style.display !== 'inline') found.push(`${name} is wider than its box`);
      if (el.matches('button, input, textarea, a') && height < 47.5) found.push(`${name} is ${Math.round(height)} high`);
    }
    return found;
  });
}

/** Inside the window and with nothing on top. */
async function inView(page: Page, selector: string) {
  return page.locator(selector).first().evaluate((el) => {
    const { left, top, width, height, bottom } = el.getBoundingClientRect();
    const hit = document.elementFromPoint(left + width / 2, top + Math.min(height / 2, 20));
    return top >= 0 && bottom <= window.innerHeight + 1 && (el.contains(hit) || Boolean(hit?.contains(el)));
  });
}

const settle = (page: Page) => page.waitForTimeout(1400); // the seven rules take about 1.2 s
async function shot(page: Page, name: string, fullPage = false) {
  if (!process.env.SHOTS) return;
  await page.addStyleTag({ content: 'nextjs-portal { display: none }' }); // the badge of the development server
  await page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage });
}

for (const direction of DIRECTIONS) {
  for (const [width, height] of WIDTHS) {
    test(`${direction} at ${width}: bill and yes stay in view, nothing is cut`, async ({ page }) => {
      const problems: string[] = [];
      page.on('pageerror', (error) => problems.push(error.message));
      await page.setViewportSize({ width, height });
      await replay(page);
      await page.goto(`/design-lab#${direction}/home`);
      await expect(page.getByText('Chole Bhature (Combo)')).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      problems.push(...await faults(page));
      await shot(page, `${direction}-home-${width}`, true);

      await page.locator('main button[type=submit]').click();
      for (const n of [1, 2, 3]) {
        if (n > 1) {
          await page.locator('#chat-prompt').fill(MESSAGES[n - 2]!);
          await page.locator('#chat-prompt').press('Enter');
        }
        await expect(page.locator('[data-yes-button]')).toHaveText(YES[n - 1]!);
        await settle(page);
        problems.push(...(await faults(page)).map((fault) => `message ${n}: ${fault}`));
        for (const part of ['[data-yes-button]', '[data-bill] h2', '[data-bill] [aria-label^="Quantity"]']) {
          if (!await inView(page, part)) problems.push(`message ${n}: ${part} is not in view`);
        }
        await shot(page, `${direction}-chat-${n}-${width}`);
        if (n === 1) await shot(page, `${direction}-chat-full-${width}`, true);
      }

      await page.getByRole('button', { name: /^One more/ }).click();
      await expect(page.locator('[data-yes-button]')).toHaveText('Yes, order for ₹276');
      await page.locator('[data-yes-button]').click();
      await expect(page.locator('[data-bill] [aria-current="step"]')).toContainText('Preparing');
      await settle(page);
      problems.push(...(await faults(page)).map((fault) => `order: ${fault}`));
      await shot(page, `${direction}-order-${width}`);
      expect([...new Set(problems)]).toEqual([]);
    });
  }

  test(`${direction}: the page stands still with reduced motion`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await replay(page);
    await page.goto(`/design-lab#${direction}/home`);
    await page.locator('main button[type=submit]').click();
    await expect(page.locator('[data-yes-button]')).toHaveText(YES[0]!);
    const moving = await page.evaluate(() => document.getAnimations()
      .filter((animation) => animation.playState === 'running' && Number(animation.effect?.getComputedTiming().duration) > 1).length);
    expect(moving).toBe(0);
  });
}
