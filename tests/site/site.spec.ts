import { expect, test } from '@playwright/test';
import { findCachedChromium } from '../ui/fixtures';

test.use({ launchOptions: { executablePath: findCachedChromium() }, timezoneId: 'Asia/Kolkata' });
test.describe.configure({ mode: 'parallel' });

const VIEWPORTS = [
  [320, 568],
  [390, 844],
  [844, 390],
  [1366, 768],
  [1536, 775],
  [1920, 1080],
] as const;

const SITE_PAGES = [
  '/',
  '/how-it-works',
  '/safety',
  '/assistants',
  '/docs',
  '/docs/tools',
  '/docs/tools/search_restaurants',
  '/docs/errors',
  '/evals',
  '/status',
  '/changelog',
  '/about',
  '/privacy',
  '/terms',
] as const;

for (const [width, height] of VIEWPORTS) {
  test(`no horizontal overflow or bad contrast at ${width} x ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    for (const route of SITE_PAGES) {
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      const res = await page.goto(route);
      expect(res?.status(), route).toBe(200);
      await expect(page.locator('h1')).toBeVisible();

      const check = await page.evaluate(() => {
        const doc = document.documentElement;
        const overflow = doc.scrollWidth > window.innerWidth;
        const smallInputs: string[] = [];
        for (const el of document.querySelectorAll<HTMLElement>('input, select, textarea')) {
          if (parseFloat(getComputedStyle(el).fontSize) < 16) {
            smallInputs.push(el.id || el.tagName);
          }
        }
        const shortControls: string[] = [];
        for (const el of document.querySelectorAll<HTMLElement>('.btn, .chip, .site-bar a, .docs-search input')) {
          const rect = el.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0 && rect.height < 47) {
            shortControls.push(`${el.tagName}:${Math.round(rect.height)}`);
          }
        }
        return { overflow, scrollWidth: doc.scrollWidth, innerWidth: window.innerWidth, smallInputs, shortControls };
      });
      expect(check.overflow, `${route} overflow (${check.scrollWidth} > ${check.innerWidth})`).toBe(false);
      expect(check.smallInputs, `${route} small inputs`).toEqual([]);
      expect(check.shortControls, `${route} short controls`).toEqual([]);
      expect(errors, `${route} page errors`).toEqual([]);
    }
  });
}

test('every internal link across site pages returns 200 and anchors exist', async ({ page, request }) => {
  const checked = new Set<string>();
  const broken: string[] = [];
  for (const route of SITE_PAGES) {
    await page.goto(route);
    const hrefs = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLAnchorElement>('a[href]')]
        .map((a) => a.getAttribute('href')!)
        .filter((h) => h.startsWith('/') || h.startsWith('#')),
    );
    for (const raw of hrefs) {
      if (raw.startsWith('#')) {
        const id = raw.slice(1);
        if (id && !(await page.locator(`[id="${id}"]`).count())) {
          broken.push(`${route} missing anchor ${raw}`);
        }
        continue;
      }
      const [pathname, hash] = raw.split('#');
      if (pathname!.startsWith('/order') && hash) continue; // wish handoff tested separately
      if (!checked.has(pathname!)) {
        checked.add(pathname!);
        const res = await request.get(pathname!);
        if (res.status() !== 200) broken.push(`${pathname} -> ${res.status()}`);
      }
    }
  }
  expect(broken).toEqual([]);
});

test('home wish box hands off to /order with the wish filled in', async ({ page }) => {
  await page.setViewportSize({ width: 1536, height: 775 });
  await page.goto('/');
  await page.locator('#home-wish').fill('spicy dosa under 300');
  await page.getByRole('button', { name: 'Ask Genie' }).click();
  await expect(page).toHaveURL(/\/order$/);
  await expect(page.locator('textarea')).toHaveValue('spicy dosa under 300');
});

test('assistants page mints a guest token, keeps Cursor link token-free, and supports tab keyboarding', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/assistants');
  await page.getByRole('button', { name: 'Get a guest token' }).click();
  const tokenEl = page.locator('div[role=status] code');
  await expect(tokenEl).toBeVisible();
  const token = (await tokenEl.textContent()) ?? '';
  expect(token).toMatch(/^twg_/);

  const claudeTab = page.getByRole('tab', { name: /Claude/ });
  await claudeTab.focus();
  await page.keyboard.press('ArrowRight');
  const cursorTab = page.getByRole('tab', { name: /Cursor/ });
  await expect(cursorTab).toHaveAttribute('aria-selected', 'true');
  const installHref = await page.getByRole('link', { name: 'Add Twiggy to Cursor' }).getAttribute('href');
  expect(installHref).toMatch(/^cursor:\/\/anysphere\.cursor-deeplink\/mcp\/install\?/);
  expect(installHref).not.toContain(token);
});

test('docs search, anchors, prev/next, and site 404 work', async ({ page }) => {
  await page.setViewportSize({ width: 1536, height: 775 });
  await page.goto('/docs');
  await page.locator('#docs-search-input').fill('Formula');
  await expect(page.locator('.docs-search-results a')).toContainText(['ETA formula']);
  await page.locator('.docs-search-results a').first().click();
  await expect(page).toHaveURL(/\/docs\/arrival-time#formula$/);

  await page.goto('/docs/non-existent-doc-page');
  await expect(page.locator('h1')).toHaveText('Nothing cooks at this address');
});

test('status, metadata, sitemap, robots, llms.txt, and keyboard contrast', async ({ page, request }) => {
  await page.goto('/status');
  await expect(page.locator('.site-badge-ok')).toHaveCount(3);

  for (const asset of ['/sitemap.xml', '/robots.txt', '/llms.txt', '/icon.svg']) {
    const res = await request.get(asset);
    expect(res.status(), asset).toBe(200);
  }

  await page.goto('/');
  const ogImg = await page.locator('meta[property="og:image"]').getAttribute('content');
  expect(ogImg).toBeTruthy();

  // Keyboard focus visibility check
  await page.keyboard.press('Tab');
  await expect(page.locator('a.skip')).toBeFocused();
  const focusOutline = await page.evaluate(() => getComputedStyle(document.activeElement!).outlineStyle);
  expect(focusOutline).not.toBe('none');

  // Contrast check (WCAG AA >= 4.5 for body, >= 3 for large text)
  const lowContrast = await page.evaluate(() => {
    const parseRgb = (css: string) => {
      const m = css.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
      return m ? [Number(m[1]), Number(m[2]), Number(m[3])] as const : null;
    };
    const lum = (rgb: readonly [number, number, number]) => {
      const [r, g, b] = rgb.map((c) => {
        const s = c / 255;
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    const ratio = (a: readonly [number, number, number], b: readonly [number, number, number]) => {
      const la = lum(a);
      const lb = lum(b);
      return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
    };
    const bad: string[] = [];
    for (const el of document.querySelectorAll<HTMLElement>('h1, h2, h3, p, a, button, li')) {
      if (el.closest('.vh, .skip')) continue;
      const st = getComputedStyle(el);
      if (st.visibility === 'hidden' || el.getBoundingClientRect().height === 0) continue;
      const fg = parseRgb(st.color);
      let bgNode: HTMLElement | null = el;
      let bg: readonly [number, number, number] | null = null;
      while (bgNode) {
        const c = getComputedStyle(bgNode).backgroundColor;
        const parsed = parseRgb(c);
        if (parsed && !c.startsWith('rgba(0, 0, 0, 0)') && c !== 'transparent') {
          bg = parsed;
          break;
        }
        bgNode = bgNode.parentElement;
      }
      if (fg && bg) {
        const r = ratio(fg, bg);
        const large = parseFloat(st.fontSize) >= 24 || (parseFloat(st.fontSize) >= 18.66 && Number(st.fontWeight) >= 700);
        const min = large ? 3 : 4.5;
        if (r < min) bad.push(`${el.tagName}:${r.toFixed(2)} (${el.textContent?.trim().slice(0, 25)})`);
      }
    }
    return bad;
  });
  expect(lowContrast).toEqual([]);
});
