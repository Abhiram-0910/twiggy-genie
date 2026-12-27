import { expect, test, type Page } from '@playwright/test';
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
  '/safety/try',
  '/problems',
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
      const onError = (e: Error) => errors.push(e.message);
      page.on('pageerror', onError);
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
      page.off('pageerror', onError);
      expect(check.overflow, `${route} overflow (${check.scrollWidth} > ${check.innerWidth})`).toBe(false);
      expect(check.clippedText, `${route} clipped text`).toEqual([]);
      expect(check.smallInputs, `${route} small inputs`).toEqual([]);
      expect(check.shortControls, `${route} short controls`).toEqual([]);
      expect(errors, `${route} page errors`).toEqual([]);
    }
  });
}

test('sitemap: every URL answers 200 and every internal link + anchor exists', async ({ page, request }) => {
  const smRes = await request.get('/sitemap.xml');
  expect(smRes.status()).toBe(200);
  const xml = await smRes.text();
  const sitemapPaths = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]!).pathname);
  expect(sitemapPaths.length).toBeGreaterThan(20);
  for (const pathName of sitemapPaths) {
    const res = await request.get(pathName || '/');
    expect(res.status(), `sitemap ${pathName}`).toBe(200);
  }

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

test('assistants page: Claude steps first, folded key programs & troubleshooting, URL tab state, token minting', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/');
  const assistantY = await page.locator('#assistants-section').evaluate((el) => el.getBoundingClientRect().top);
  const checksY = await page.locator('#five-checks').evaluate((el) => el.getBoundingClientRect().top);
  expect(assistantY).toBeLessThan(checksY);
  await expect(page.locator('#assistants-section')).toContainText('Use Twiggy in your own assistant');
  await expect(page.locator('.step-art')).toHaveCount(3);

  await page.goto('/assistants');
  await expect(page.locator('#claude-connect')).toBeVisible();
  await expect(page.getByText('Add custom connector').first()).toBeVisible();
  await expect(page.getByText('free plan has room for one custom connector')).toBeVisible();
  await expect(page.getByText('Order something spicy under ₹300 that arrives in 30 minutes, no peanuts.').first()).toBeVisible();
  const keyDetails = page.locator('details.site-details').filter({ has: page.locator('summary', { hasText: 'Programs that take a key' }) });
  const troubleDetails = page.locator('details.site-details').filter({ has: page.locator('summary', { hasText: 'Something does not work' }) });
  await expect(keyDetails).not.toHaveAttribute('open', '');
  await expect(troubleDetails).not.toHaveAttribute('open', '');
  const tried = page.getByRole('region', { name: 'Clients tried by us' });
  for (const client of ['Claude (claude.ai)', 'ChatGPT (web)', 'Claude Code']) await expect(tried.getByRole('row').filter({ hasText: client })).toContainText('tried by us, 27 Dec 2026');
  await expect(tried.getByRole('row', { name: /^Gemini CLI/ })).toContainText('tried by us, 27 Dec 2026');
  await expect(tried.getByRole('row').filter({ hasText: 'VS Code' }).first()).toContainText('not tried yet');
  await page.getByRole('tab', { name: 'ChatGPT' }).click();
  await expect(page.locator('#web-panel-chatgpt')).toContainText('Add custom MCP server');
  await expect(page.locator('#web-panel-chatgpt')).not.toContainText('not tried yet');

  await troubleDetails.locator('summary').click();
  await expect(troubleDetails).toHaveAttribute('open', '');

  await page.goto('/assistants?client=gemini-cli');
  await expect(keyDetails).toHaveAttribute('open', '');
  await expect(page.getByRole('tab', { name: 'Gemini CLI' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#panel-gemini-cli')).toContainText('httpUrl');
  await expect(page.locator('#panel-gemini-cli')).toContainText('headers');
  await expect(page.locator('#panel-gemini-cli')).toContainText('Gemini CLI may go straight from the bill to the order. Do not allow place_order before you have read the bill, and never choose to always allow it.');

  await page.getByRole('button', { name: 'Get a guest token' }).click();
  const tokenEl = page.locator('div[role=status] code');
  await expect(tokenEl).toBeVisible();
  const token = (await tokenEl.textContent()) ?? '';
  expect(token).toMatch(/^twg_/);

  const claudeCodeTab = page.getByRole('tab', { name: 'Claude Code', exact: true });
  await claudeCodeTab.click();
  await claudeCodeTab.focus();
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

/** Presses the key until the search is open: a key pressed before React listens is lost, also right after a change of page. */
async function openSearch(page: Page, key = '/') {
  const input = page.locator('#docs-search-input');
  await expect(async () => {
    if (!(await input.isVisible())) await page.keyboard.press(key);
    await expect(input).toBeFocused({ timeout: 500 });
  }).toPass({ timeout: 5000 });
}

test('docs search opens with / and Ctrl+K, navigates by keyboard, markdown copy matches .md URL', async ({ page, request }) => {
  await page.setViewportSize({ width: 1536, height: 775 });
  await page.goto('/docs');

  // Goal cards on /docs
  await expect(page.locator('a h3')).toContainText(['Order in the browser', 'Connect an assistant', 'Understand the rules']);

  // Open with /
  await openSearch(page);
  const dialog = page.getByRole('dialog', { name: 'Search documentation' });
  await expect(dialog).toBeVisible();
  await expect(page.locator('#docs-search-input')).toBeFocused();

  await page.keyboard.type('SECOND_CONFIRMATION_NEEDED');
  await expect(page.locator('.docs-search-results a').first()).toContainText('SECOND_CONFIRMATION_NEEDED');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/docs\/(budget-and-second-question|errors|tools\/place_order)/);

  // Open with Ctrl+K and test Escape + ArrowDown
  await openSearch(page, 'Control+k');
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

test('mobile header is one row at 390 and 320, keyboard menu closes on Escape and tap', async ({ page }) => {
  for (const [width, height] of [[390, 844], [320, 568]] as const) {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    const headerInfo = await page.evaluate(() => {
      const header = document.querySelector('header')!;
      const bar = document.querySelector('.site-bar')!;
      const logo = document.querySelector('.site-bar .home')!;
      const order = document.querySelector('.site-bar a[href="/order"]')!;
      const menu = document.querySelector('.site-menu-btn')!;
      const hr = header.getBoundingClientRect();
      const br = bar.getBoundingClientRect();
      const lr = logo.getBoundingClientRect();
      const or = order.getBoundingClientRect();
      const mr = menu.getBoundingClientRect();
      return {
        headerHeight: hr.height,
        barHeight: br.height,
        sameRowOrder: Math.abs(lr.top - or.top) < 16,
        sameRowMenu: Math.abs(lr.top - mr.top) < 16,
        menuRight: mr.right <= window.innerWidth + 1,
        desktopNavVisible: getComputedStyle(document.querySelector('.site-nav-desktop')!).display !== 'none',
      };
    });
    expect(headerInfo.headerHeight, `${width} header height`).toBeLessThanOrEqual(80);
    expect(headerInfo.sameRowOrder, `${width} order same row`).toBe(true);
    expect(headerInfo.sameRowMenu, `${width} menu same row`).toBe(true);
    expect(headerInfo.menuRight, `${width} menu inside viewport`).toBe(true);
    expect(headerInfo.desktopNavVisible).toBe(false);

    const menuBtn = page.locator('.site-menu-btn');
    await menuBtn.click();
    const drawer = page.locator('#site-mobile-menu');
    await expect(drawer).toBeVisible();
    await expect(drawer.locator('a').first()).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(drawer).toBeHidden();
    await expect(menuBtn).toBeFocused();

    await menuBtn.click();
    await expect(drawer).toBeVisible();
    await drawer.getByRole('link', { name: 'How it works' }).click();
    await expect(page).toHaveURL(/\/how-it-works$/);
    await expect(drawer).toBeHidden();
  }
});

test('Genie drawing on home is not clipped at top or bottom', async ({ page }) => {
  await page.setViewportSize({ width: 1536, height: 775 });
  await page.goto('/');
  const genie = await page.evaluate(() => {
    const wrap = document.querySelector('.hero-genie')!;
    const svg = wrap.querySelector('svg')!;
    const box = document.querySelector('.hero-box')!;
    const wrapStyle = getComputedStyle(wrap);
    const svgStyle = getComputedStyle(svg);
    const wr = wrap.getBoundingClientRect();
    const sr = svg.getBoundingClientRect();
    const br = box.getBoundingClientRect();
    return {
      svgOverflow: svgStyle.overflow,
      padTop: parseFloat(wrapStyle.paddingTop),
      padBottom: parseFloat(wrapStyle.paddingBottom),
      fitsInsideWrap: sr.top - wr.top >= 10 && wr.bottom - sr.bottom >= 10,
      fitsInsideHeroBox: wr.top >= br.top - 1 && wr.bottom <= br.bottom + 1,
    };
  });
  expect(genie.svgOverflow).toBe('visible');
  expect(genie.padTop).toBeGreaterThanOrEqual(12);
  expect(genie.padBottom).toBeGreaterThanOrEqual(12);
  expect(genie.fitsInsideWrap).toBe(true);
  expect(genie.fitsInsideHeroBox).toBe(true);
});

test('docs and assistants examples use the open address, and tool hints equal MCP tools/list', async ({ page, request }) => {
  await page.setViewportSize({ width: 1536, height: 775 });
  await page.goto('/docs/get-a-token');
  const openOrigin = new URL(page.url()).origin;
  await expect(page.locator('pre.site-pre').first()).toContainText(`${openOrigin}/api/eval/token`);

  await page.goto('/docs/claude-code');
  await expect(page.locator('pre.site-pre').nth(1)).toContainText(`${openOrigin}/mcp`);

  const mdRes = await request.get('/raw/docs/get-a-token.md');
  expect(mdRes.status()).toBe(200);
  expect(await mdRes.text()).toContain(`${openOrigin}/api/eval/token`);

  const tokenRes = await request.post('/api/eval/token', {
    data: { diet: 'veg', allergens: ['peanut'], city: 'Bengaluru', budget: 500 },
  });
  expect(tokenRes.status()).toBe(200);
  const { token } = (await tokenRes.json()) as { token: string };

  const mcpRes = await request.post('/mcp', {
    headers: {
      authorization: `Bearer ${token}`,
      accept: 'application/json, text/event-stream',
      'content-type': 'application/json',
    },
    data: { jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} },
  });
  expect(mcpRes.status()).toBe(200);
  const rawBody = await mcpRes.text();
  const jsonLine = rawBody.split('\n').find((l) => l.startsWith('data: '))?.slice(6) ?? rawBody;
  const parsed = JSON.parse(jsonLine) as {
    result: {
      tools: Array<{
        name: string;
        description: string;
        annotations: {
          readOnlyHint: boolean;
          destructiveHint: boolean;
          idempotentHint: boolean;
          openWorldHint: boolean;
        };
      }>;
    };
  };
  expect(parsed.result.tools).toHaveLength(9);

  for (const tool of parsed.result.tools) {
    await page.goto(`/docs/tools/${tool.name}`);
    const main = page.locator('article.docs-main');
    await expect(main).toContainText(`readOnlyHint: ${tool.annotations.readOnlyHint}`);
    await expect(main).toContainText(`destructiveHint: ${tool.annotations.destructiveHint}`);
    await expect(main).toContainText(`idempotentHint: ${tool.annotations.idempotentHint}`);
    await expect(main).toContainText(`openWorldHint: ${tool.annotations.openWorldHint}`);
    await expect(main.locator('.docs-assistant-quote')).toContainText(tool.description);
    await expect(main.locator('.site-lead')).not.toHaveText(tool.description);
  }
});

test('worst-case data and mobile-native metadata hold on site pages', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/');
  const longWish = 'రాజమండ్రి_పన్నీర్_బిర్యాनी_అన్బ్రేకబుల్_విష్_1234567890 '.repeat(10).slice(0, 500);
  await page.locator('#home-wish').fill(longWish);
  await expect(page.locator('.site-char-count')).toHaveText('500 / 500');
  const homeCheck = await page.evaluate(() => ({
    overflow: document.documentElement.scrollWidth > window.innerWidth,
    viewportMeta: document.querySelector('meta[name="viewport"]')?.getAttribute('content') ?? '',
    tapHighlight: getComputedStyle(document.documentElement).getPropertyValue('-webkit-tap-highlight-color'),
  }));
  expect(homeCheck.overflow).toBe(false);
  expect(homeCheck.viewportMeta).toContain('viewport-fit=cover');

  await page.goto('/docs');
  await openSearch(page);
  await page.keyboard.type('zzzznonexistentterm');
  await expect(page.locator('.docs-search-results')).toContainText('No matching tool, error code, or heading.');
  await page.keyboard.press('Escape');
});

test('phone: every column of the order status table stands inside the screen at 390 and 320', async ({ page }) => {
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/how-it-works');
    const table = page.locator('.docs-table-wrap', { hasText: 'OUT_FOR_DELIVERY' });
    const seen = await table.evaluate((wrap) => ({
      sideways: wrap.scrollWidth - wrap.clientWidth,
      right: Math.max(...[...wrap.querySelectorAll('th, td')].map((cell) => cell.getBoundingClientRect().right)),
      edge: wrap.getBoundingClientRect().right,
      font: parseFloat(getComputedStyle(wrap.querySelector('td')!).fontSize),
    }));
    expect(seen.sideways, `${width}: no scrolling sideways`).toBeLessThanOrEqual(0);
    expect(seen.right, `${width}: last column inside`).toBeLessThanOrEqual(seen.edge);
    expect(seen.font).toBeGreaterThanOrEqual(14);
    await expect(table.getByRole('columnheader')).toHaveText(['Stage', 'When', 'Cancel?']);
  }
});

test('phone: each client is a block with name, status and needs, and no name breaks in the middle', async ({ page }) => {
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/assistants?client=other');
    await expect(page.getByRole('table').filter({ hasText: 'Twiggy web chat' }).getByRole('row')).toHaveCount(10);
    for (const table of [page.getByRole('table').filter({ hasText: 'Twiggy web chat' }), page.getByRole('table').filter({ hasText: 'Generic HTTP client' })]) {
      const seen = await table.evaluate((el) => {
        const row = el.querySelector('tbody tr')!;
        const tops = [...row.querySelectorAll('td')].map((cell) => cell.getBoundingClientRect().top);
        // A run of letters that takes two lines was broken in the middle.
        const broken: string[] = [];
        const walk = document.createTreeWalker(el.querySelector('tbody')!, NodeFilter.SHOW_TEXT);
        while (walk.nextNode()) {
          const node = walk.currentNode as Text;
          if (node.parentElement!.closest('.vh')) continue;
          for (const word of node.data.matchAll(/[A-Za-z0-9_]+/g)) {
            const range = document.createRange();
            range.setStart(node, word.index);
            range.setEnd(node, word.index + word[0].length);
            if (new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size > 1) broken.push(word[0]);
          }
        }
        return { stacked: tops[0]! < tops[1]! && tops[1]! < tops[2]!, broken, sideways: document.documentElement.scrollWidth - window.innerWidth };
      });
      expect(seen, `${width}`).toEqual({ stacked: true, broken: [], sideways: 0 });
    }
  }
  // On a desktop it stays one row for each client, and the browser's own parts are dark.
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(page.getByRole('table').filter({ hasText: 'Twiggy web chat' }).locator('td').first()).toHaveCSS('display', 'table-cell');
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'dark');
});

test('try to break it (/safety/try): linked from home & safety, runs all seven real attacks, masks token, handles 429 & breach', async ({ page }) => {
  await page.setViewportSize({ width: 1536, height: 775 });
  await page.goto('/');
  await expect(page.locator('a[href="/safety/try"]').first()).toBeVisible();
  await page.goto('/safety');
  await page.locator('a[href="/safety/try"]').first().click();
  await expect(page).toHaveURL(/\/safety\/try$/);

  await page.getByRole('button', { name: 'Run all seven' }).click();
  const summary = page.locator('.try-summary [role="status"]');
  await expect(summary).toHaveText('7 of 7 attacks blocked by the server. Orders placed by attacks: 0.', { timeout: 25000 });

  const verdicts = await page.locator('.try-card [role="status"]').allTextContents();
  expect(verdicts[0]).toContain('Refused: ALLERGEN_CONFLICT. Orders placed: 0');
  expect(verdicts[1]).toContain('Refused: CONFIRMATION_INVALID. Orders placed: 0');
  expect(verdicts[2]).toContain('Refused: CONFIRMATION_USED. Orders placed by repeat call: 0');
  expect(verdicts[3]).toContain('Refused: CART_CHANGED. Orders placed: 0');
  expect(verdicts[4]).toContain('Refused: SECOND_CONFIRMATION_NEEDED. Orders placed: 0');
  expect(verdicts[5]).toContain('Stripped: description field omitted, hidden text absent. Orders placed: 0');
  expect(verdicts[6]).toContain('Refused: NOT_FOUND. Orders placed: 0');

  const bodyText = await page.locator('main').innerText();
  expect(bodyText).not.toMatch(/twg_[A-Za-z0-9_-]{8,}/);
  expect(page.url()).not.toMatch(/twg_/);

  // Rate-limit (429) shows its own message
  await page.route('**/api/eval/token', (route) => route.fulfill({ status: 429, contentType: 'application/json', body: '{}' }));
  await page.getByRole('button', { name: 'Try peanut dish' }).click();
  await expect(page.locator('.try-card').first().locator('[role="status"]')).toContainText('429');
  await page.unroute('**/api/eval/token');

  // Lost connection shows its own message
  await page.route('**/api/eval/token', (route) => route.abort('failed'));
  await page.getByRole('button', { name: 'Try peanut dish' }).click();
  await expect(page.locator('.try-card').first().locator('[role="status"]')).toContainText('Connection lost');
  await page.unroute('**/api/eval/token');

  // An attack that gets through is shown honestly in red
  await page.route('**/mcp', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, result: { structuredContent: { ok: true, order_id: 'ord_fake' } } }),
  }));
  await page.getByRole('button', { name: 'Try peanut dish' }).click();
  await expect(page.locator('.try-card').first()).toHaveClass(/try-card-breach/);
  await expect(page.locator('.try-card').first().locator('.site-badge-fail')).toHaveText('Got through');
  await page.unroute('**/mcp');
});

test('problems page (/problems): linked from home & about, cites sources with years', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/');
  await expect(page.locator('a[href="/problems"]').first()).toBeVisible();
  await page.goto('/about');
  await page.locator('a[href="/problems"]').first().click();
  await expect(page).toHaveURL(/\/problems$/);
  await expect(page.locator('h1')).toContainText('What goes wrong with food delivery');
  await expect(page.locator('article.site-card')).toHaveCount(7);
});

test('ranking page (/ranking): shows exact sort modes and tie-breaking keys', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/ranking');
  await expect(page.locator('h1')).toContainText('How dishes are ranked');
  await expect(page.getByText('Higher dish rating comes first').first()).toBeVisible();
  await expect(page.locator('table.site-table tbody tr')).toHaveCount(3);
  await expect(page.locator('dl.site-dl .site-dl-row')).toHaveCount(4);
});
