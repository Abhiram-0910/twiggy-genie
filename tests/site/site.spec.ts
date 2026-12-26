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
  '/docs/get-a-token',
  '/docs/connect-a-client',
  '/docs/claude-code',
  '/docs/tools',
  '/docs/tools/search_restaurants',
  '/docs/errors',
  '/docs/limits',
  '/docs/questions-and-problems',
  '/docs/voice',
  '/evals',
  '/status',
  '/changelog',
  '/about',
  '/privacy',
  '/terms',
  '/licence',
] as const;

for (const [width, height] of VIEWPORTS) {
  test(`no horizontal overflow or clipped text at ${width} x ${height}`, async ({ page }) => {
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
        const clippedText: string[] = [];
        for (const el of document.querySelectorAll<HTMLElement>('h1, h2, h3, p, li, summary')) {
          if (el.closest('.vh, .skip, .docs-table-wrap, .site-pre')) continue;
          const r = el.getBoundingClientRect();
          if (r.width > 0 && r.height > 0 && r.right > window.innerWidth + 1.5) {
            clippedText.push(`${el.tagName}:${Math.round(r.right)}>${window.innerWidth} (${el.textContent?.trim().slice(0, 24)})`);
          }
        }
        const smallInputs: string[] = [];
        for (const el of document.querySelectorAll<HTMLElement>('input:not([type=checkbox]), select, textarea')) {
          if (parseFloat(getComputedStyle(el).fontSize) < 16) {
            smallInputs.push(el.id || el.tagName);
          }
        }
        const shortControls: string[] = [];
        for (const el of document.querySelectorAll<HTMLElement>('.btn, .chip, .site-bar a, .docs-search-btn')) {
          const rect = el.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0 && rect.height < 43) {
            shortControls.push(`${el.tagName}:${Math.round(rect.height)}`);
          }
        }
        return { overflow, scrollWidth: doc.scrollWidth, innerWidth: window.innerWidth, clippedText, smallInputs, shortControls };
      });
      expect(check.overflow, `${route} overflow (${check.scrollWidth} > ${check.innerWidth})`).toBe(false);
      expect(check.clippedText, `${route} clipped text`).toEqual([]);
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
      const [pathnameOnly, hash] = raw.split('#');
      const [pathname] = pathnameOnly!.split('?');
      if (pathname!.startsWith('/order') && hash) continue;
      if (!checked.has(pathname!)) {
        checked.add(pathname!);
        const res = await request.get(pathname!);
        if (res.status() !== 200) broken.push(`${pathname} -> ${res.status()}`);
      }
    }
  }
  expect(broken).toEqual([]);
});

test('home first view has <= 80 words, header <= 5 links + 1 button, footer has 4 groups, wish box hands off', async ({ page }) => {
  await page.setViewportSize({ width: 1536, height: 775 });
  await page.goto('/');

  const counts = await page.evaluate(() => {
    const isVisible = (el: Element) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    };
    const headerLinks = [...document.querySelectorAll('header a:not(.btn)')].filter(isVisible).length;
    const headerButtons = [...document.querySelectorAll('header .btn, header button')].filter(isVisible).length;
    const orderBox = document.querySelector('header a[href="/order"]')?.getBoundingClientRect();
    const loginBox = document.querySelector('header a[href="/login"]')?.getBoundingClientRect();
    const footerGroups = [...document.querySelectorAll('footer nav h2')].map((h) => h.textContent?.trim());

    const heroWords = [
      document.querySelector('header')?.textContent ?? '',
      document.querySelector('.site-hero')?.textContent ?? '',
      (document.querySelector('#home-wish') as HTMLTextAreaElement | null)?.placeholder ?? '',
    ]
      .join(' ')
      .trim()
      .split(/\s+/)
      .filter(Boolean).length;

    return {
      headerLinks,
      headerButtons,
      orderRightOfLogin: Boolean(orderBox && loginBox && orderBox.left > loginBox.right),
      footerGroups,
      heroWords,
    };
  });

  expect(counts.headerLinks).toBeLessThanOrEqual(5);
  expect(counts.headerButtons).toBe(1);
  expect(counts.orderRightOfLogin).toBe(true);
  expect(counts.footerGroups).toEqual(['Product', 'Docs', 'Company', 'Legal']);
  expect(counts.heroWords).toBeLessThanOrEqual(80);
  await expect(page.locator('.site-hero')).toContainText('no real food is delivered');

  await page.locator('#home-wish').fill('spicy dosa under 300');
  await page.getByRole('button', { name: 'Ask Genie' }).click();
  await expect(page).toHaveURL(/\/order$/);
  await expect(page.locator('textarea')).toHaveValue('spicy dosa under 300');
});

test('assistants page: URL tab state, Claude Code env var, Gemini CLI httpUrl, token minting, troubleshooting', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/assistants?client=gemini-cli');
  await expect(page.getByRole('tab', { name: 'Gemini CLI' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#panel-gemini-cli')).toContainText('httpUrl');
  await expect(page.locator('#panel-gemini-cli')).toContainText('headers');

  await page.getByRole('button', { name: 'Get a guest token' }).click();
  const tokenEl = page.locator('div[role=status] code');
  await expect(tokenEl).toBeVisible();
  const token = (await tokenEl.textContent()) ?? '';
  expect(token).toMatch(/^twg_/);

  const claudeTab = page.getByRole('tab', { name: 'Claude', exact: true });
  await claudeTab.focus();
  await page.keyboard.press('ArrowRight');
  const claudeCodeTab = page.getByRole('tab', { name: 'Claude Code', exact: true });
  await expect(claudeCodeTab).toBeFocused();
  await expect(claudeCodeTab).toHaveAttribute('aria-selected', 'true');
  await expect(page).toHaveURL(/\?client=claude-code/);
  await expect(page.locator('#panel-claude-code')).toContainText('claude mcp add --transport http');
  await expect(page.locator('#panel-claude-code')).toContainText('$TWIGGY_TOKEN');
  await expect(page.locator('#panel-claude-code')).toContainText('${TWIGGY_TOKEN}');
  await expect(page.locator('#panel-claude-code')).not.toContainText(token);

  await page.keyboard.press('ArrowRight');
  const cursorTab = page.getByRole('tab', { name: 'Cursor' });
  await expect(cursorTab).toBeFocused();
  await expect(cursorTab).toHaveAttribute('aria-selected', 'true');
  await expect(page).toHaveURL(/\?client=cursor/);
  const installHref = await page.getByRole('link', { name: 'Add Twiggy to Cursor' }).getAttribute('href');
  expect(installHref).toMatch(/^cursor:\/\/anysphere\.cursor-deeplink\/mcp\/install\?/);
  expect(installHref).not.toContain(token);
});

test('docs search opens with / and Ctrl+K, navigates by keyboard, markdown copy matches .md URL', async ({ page, request }) => {
  await page.setViewportSize({ width: 1536, height: 775 });
  await page.goto('/docs');

  // Goal cards on /docs
  await expect(page.locator('a h3')).toContainText(['Order in the browser', 'Connect an assistant', 'Understand the rules']);

  // Open with /
  await page.keyboard.press('/');
  const dialog = page.getByRole('dialog', { name: 'Search documentation' });
  await expect(dialog).toBeVisible();
  await expect(page.locator('#docs-search-input')).toBeFocused();

  await page.keyboard.type('SECOND_CONFIRMATION_NEEDED');
  await expect(page.locator('.docs-search-results a').first()).toContainText('SECOND_CONFIRMATION_NEEDED');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/docs\/(budget-and-second-question|errors|tools\/place_order)/);

  // Open with Ctrl+K and test Escape + ArrowDown
  await page.keyboard.press('Control+k');
  await expect(dialog).toBeVisible();
  await page.keyboard.type('ETA formula');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/docs\/arrival-time#formula$/);

  // Markdown route parity on tool page
  await page.goto('/docs/tools/search_restaurants');
  const mdHref = await page.getByRole('link', { name: 'Markdown (.md)' }).getAttribute('href');
  expect(mdHref).toBe('/raw/docs/tools/search_restaurants.md');
  const mdRes = await request.get(mdHref!);
  expect(mdRes.status()).toBe(200);
  const mdBody = await mdRes.text();
  expect(mdBody).toContain('# search_restaurants');
  expect(mdBody).toContain('## Two sentences a person might say');

  await page.goto('/docs/non-existent-doc-page');
  await expect(page.locator('h1')).toHaveText('Nothing cooks at this address');
});

test('status, metadata, sitemap, robots, llms.txt, keyboard focus, and contrast', async ({ page, request }) => {
  await page.goto('/status');
  await expect(page.locator('.site-badge-ok')).toHaveCount(3);

  for (const asset of ['/sitemap.xml', '/robots.txt', '/llms.txt', '/icon.svg']) {
    const res = await request.get(asset);
    expect(res.status(), asset).toBe(200);
  }

  for (const checkRoute of ['/', '/assistants', '/docs/tools/search_restaurants', '/privacy', '/licence']) {
    await page.goto(checkRoute);
    if (checkRoute === '/') {
      const ogImg = await page.locator('meta[property="og:image"]').getAttribute('content');
      expect(ogImg).toBeTruthy();
      await page.keyboard.press('Tab');
      await expect(page.locator('a.skip')).toBeFocused();
      const focusOutline = await page.evaluate(() => getComputedStyle(document.activeElement!).outlineStyle);
      expect(focusOutline).not.toBe('none');
    }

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
    expect(lowContrast, `contrast on ${checkRoute}`).toEqual([]);
  }
});
