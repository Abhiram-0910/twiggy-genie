import fs from 'node:fs';
import { expect, type Page, test } from '@playwright/test';
import { catalog, buildBengaluruFiveResult, buildCartFromDish, buildOrderFromCart, buildPreviewFromCart, rulesFor } from './fixtures';
import { faults, inView, replay, setup, stream } from './helpers';

test.use({ ...setup, hasTouch: true });
test.describe.configure({ mode: 'parallel' });

const LOW_SIZES = [
  [880, 255],
  [844, 260],
  [740, 230],
  [667, 250],
  [932, 300],
] as const;

const SHOT_DIR = process.env.SHOTS; // pictures only on request, as in helpers.shoot

const kitchenDishes = catalog.dishes.filter(({ restaurant_id }) => restaurant_id === 'R025').slice(0, 8);
const oneDish = kitchenDishes[0]!;
const oneCart = buildCartFromDish(oneDish, 1);
const eightItems = kitchenDishes.map((dish) => buildCartFromDish(dish, 1).items[0]!);
const eightTotal = eightItems.reduce((sum, { line_total }) => sum + line_total, 0);
const eightCart = { ...oneCart, items: eightItems, item_count: eightItems.length, total: eightTotal };

const groupDishes = catalog.dishes.filter(({ restaurant_id }) => restaurant_id === 'R025').slice(0, 5);
const groupItems = groupDishes.map((dish) => buildCartFromDish(dish, 1).items[0]!);
const groupNames = [null, 'Asha', 'Bala', 'Chitra', 'Deepak'];
const groupPeople = groupNames.map((name, number) => {
  const line = groupItems[number]!;
  const rules = number ? { ...rulesFor([groupDishes[number]!]), unlabelled_allergies: [] } : null;
  return { number, label: number ? `Friend ${number}` : 'Host', name, lines: [line], total: line.line_total, rules };
});
const groupAllItems = groupPeople.flatMap(({ number, lines }) =>
  lines.map((line) => ({ ...line, name: number ? `${line.name} (Friend ${number})` : line.name })),
);
const groupTotal = groupAllItems.reduce((sum, { line_total }) => sum + line_total, 0);
const groupCart = { ...oneCart, items: groupAllItems, item_count: groupAllItems.length, total: groupTotal };
const groupData = { restaurant: oneCart.restaurant, people: groupPeople, total: groupTotal, expires_at: new Date(Date.now() + 600_000).toISOString() };
const groupFriends = Object.fromEntries(groupPeople.flatMap(({ number, rules }) => (rules ? [[number, rules]] : [])));

const longAnswer = 'Here are eight dishes from this kitchen that match your rules. You can adjust quantities below, inspect every safety check, and say yes when ready to order.';
const searchResult = buildBengaluruFiveResult();

function billStream(cartObj: typeof oneCart, text: string, overBudget = false, extraReceipt: object = {}) {
  const preview = buildPreviewFromCart(cartObj, overBudget);
  const receipt = { ...preview.receipt, ...extraReceipt };
  return {
    preview: { ok: true, ...preview, receipt },
    chat: stream(
      { type: 'data-search', id: 's', data: searchResult },
      { type: 'data-cart', id: 'cart', data: cartObj },
      { type: 'data-receipt', data: { receipt_id: preview.confirmation_id, expires_at: preview.expires_at, receipt } },
      { type: 'text-start', id: 't' },
      { type: 'text-delta', id: 't', delta: text },
      { type: 'text-end', id: 't' },
    ),
  };
}

/** Verify single-scroll sheet, fixed non-overlapping footer, and single-scroll stage answer. */
async function checkLowBillLayout(page: Page, width: number, height: number, lang: 'en' | 'te') {
  expect(await faults(page), `faults at ${width}x${height} (${lang})`).toEqual([]);

  // Fixed footer: total on left, checks toggle on left, yes button on right, >= 48px, never over scroll area.
  const metrics = await page.evaluate(() => {
    const scroll = document.querySelector<HTMLElement>('.sheet .sheet-scroll')!;
    const lines = document.querySelector<HTMLElement>('.sheet .lines')!;
    const foot = document.querySelector<HTMLElement>('.sheet .foot')!;
    const total = document.querySelector<HTMLElement>('.sheet .foot .low-total')!;
    const checksBtn = document.querySelector<HTMLElement>('.sheet .foot .low-checks-btn')!;
    const yesBtn = document.querySelector<HTMLElement>('.sheet .foot .live')!;
    const vfit = document.querySelector<HTMLElement>('.stage .v-fit')!;
    const talk = document.querySelector<HTMLElement>('.stage .talk')!;
    const sb = scroll.getBoundingClientRect();
    const fb = foot.getBoundingClientRect();
    const tb = total.getBoundingClientRect();
    const yb = yesBtn.getBoundingClientRect();
    const cb = checksBtn.getBoundingClientRect();
    return {
      sheetScrolls: scroll.scrollHeight > scroll.clientHeight,
      linesSelfScroll: lines.scrollHeight > lines.clientHeight + 2,
      linesOverflowY: getComputedStyle(lines).overflowY,
      footBelowScroll: fb.top >= sb.bottom - 1,
      totalLeftOfYes: tb.left < yb.left && tb.right <= yb.left + 4,
      yesHeight: yb.height,
      checksHeight: cb.height,
      talkSelfClips: talk.scrollHeight > talk.clientHeight + 2,
      talkMask: getComputedStyle(talk).maskImage,
      vfitOverflowY: getComputedStyle(vfit).overflowY,
    };
  });

  expect(metrics.linesSelfScroll, `lines must not scroll by itself at ${width}x${height}`).toBe(false);
  expect(metrics.linesOverflowY).toBe('visible');
  expect(metrics.footBelowScroll, `footer must not cover scroll area at ${width}x${height}`).toBe(true);
  expect(metrics.totalLeftOfYes, `total must be left of yes button at ${width}x${height}`).toBe(true);
  expect(metrics.yesHeight, `yes button >= 48px at ${width}x${height}`).toBeGreaterThanOrEqual(47.5);
  expect(metrics.checksHeight, `checks button >= 48px at ${width}x${height}`).toBeGreaterThanOrEqual(47.5);
  expect(metrics.talkSelfClips, `Genie answer must not clip at ${width}x${height}`).toBe(false);
  expect(metrics.talkMask).toBe('none');
  expect(metrics.vfitOverflowY).toBe('auto');
  const overlap = await page.evaluate(() => {
    const ta = document.querySelector<HTMLElement>('.say[data-small] textarea');
    const bar = document.querySelector<HTMLElement>('.say[data-small] .bar');
    if (!ta || !bar) return false;
    return ta.getBoundingClientRect().right > bar.getBoundingClientRect().left + 1;
  });
  expect(overlap, `input must not overlap mic/send bar at ${width}x${height}`).toBe(false);
  expect(await inView(page, '.sheet .foot .low-total')).toEqual([]);
  expect(await inView(page, '.sheet .foot .low-checks-btn')).toEqual([]);
  expect(await inView(page, '.sheet .foot .live')).toEqual([]);
}

for (const [width, height] of LOW_SIZES) {
  test(`eight dishes with notes, checks tap, cart and running order at ${width}x${height} (en & te)`, async ({ page }) => {
    for (const lang of ['en', 'te'] as const) {
      const { chat, preview } = billStream(eightCart, longAnswer);
      const order = buildOrderFromCart(eightCart, 'PREPARING');
      const emptyCart = { restaurant: null, items: [], item_count: 0, total: 0 };
      const orderChat = stream(
        { type: 'data-cart', id: 'cart-empty', data: emptyCart },
        { type: 'data-order', id: 'o', data: order },
        { type: 'text-start', id: 't2' },
        { type: 'text-delta', id: 't2', delta: 'Order placed.' },
        { type: 'text-end', id: 't2' },
      );
      let chatCalls = 0;
      let ordered = false;
      await replay(page, {
        'GET /api/language': { ok: true, language: lang },
        '/api/orders/preview': preview,
      });
      await page.route('**/api/cart', (route) => route.fulfill({ json: { ok: true, ...(ordered ? emptyCart : eightCart) } }));
      await page.route('**/api/orders', (route) => route.fulfill({ json: { ok: true, orders: ordered ? [order] : [] } }));
      await page.route('**/api/chat', (route) => {
        chatCalls += 1;
        if (chatCalls === 1) return route.fulfill({ headers: { 'content-type': 'text/event-stream; charset=utf-8', 'x-vercel-ai-ui-message-stream': 'v1' }, body: chat });
        ordered = true;
        return route.fulfill({ headers: { 'content-type': 'text/event-stream; charset=utf-8', 'x-vercel-ai-ui-message-stream': 'v1' }, body: orderChat });
      });
      await page.setViewportSize({ width, height });
      await page.goto('/order');
      await page.locator('textarea').fill('eight dishes');
      await page.locator('.say form button[type=submit]').click();
      await expect(page.locator('.sheet .foot .live.ready')).toBeVisible();
      await page.waitForTimeout(450);

      await checkLowBillLayout(page, width, height, lang);

      // Verify scrolling the single sheet area reaches from restaurant h2 down to the last note.
      const scrollBox = page.locator('.sheet .sheet-scroll');
      const startTop = await scrollBox.evaluate((el) => el.scrollTop);
      expect(startTop).toBe(0);
      await scrollBox.evaluate((el) => { el.scrollTop = el.scrollHeight; });
      const endScroll = await scrollBox.evaluate((el) => ({ top: el.scrollTop, max: el.scrollHeight - el.clientHeight }));
      expect(endScroll.max).toBeGreaterThan(20);
      expect(endScroll.top).toBeGreaterThan(0);
      await expect(page.locator('.sheet .note summary')).toBeVisible();

      if (lang === 'en') {
        await scrollBox.evaluate((el) => { el.scrollTop = 0; });
        if (SHOT_DIR) fs.mkdirSync(SHOT_DIR, { recursive: true });
        if (SHOT_DIR) await page.screenshot({ path: `${SHOT_DIR}/low-bill-${width}x${height}.png` });
      }

      // Tap checks summary button to show all 5 checks, then tap again to hide.
      const checksBtn = page.locator('.sheet .foot .low-checks-btn');
      await expect(checksBtn).toContainText(lang === 'en' ? '5 of 5 checks passed' : '5లో 5 తనిఖీలు సరిపోయాయి');
      await checksBtn.tap();
      await expect(page.locator('.low-checks-panel .checks li')).toHaveCount(5);
      expect(await faults(page), `checks open at ${width}x${height} (${lang})`).toEqual([]);
      await checksBtn.tap();
      await expect(page.locator('.low-checks-panel')).toHaveCount(0);

      // Place order -> running order (RoadSheet) must also use one scroll area and fixed footer.
      await page.locator('.sheet .foot .live.ready').tap();
      await expect(page.locator('.app')).toHaveAttribute('data-s', 'placed');
      await page.waitForTimeout(450);
      expect(await faults(page), `running order at ${width}x${height} (${lang})`).toEqual([]);
      expect(await inView(page, '.sheet .foot .low-total')).toEqual([]);
      await page.unrouteAll({ behavior: 'ignoreErrors' });
    }
  });
}

test('one dish, failed check in words, cart sheet, group of five, and second question at low sizes (en & te)', async ({ page }) => {
  for (const [width, height] of LOW_SIZES) {
    for (const lang of ['en', 'te'] as const) {
      // 1. One dish + failed check (must show failure in words, never only as a number)
      const onePreview = buildPreviewFromCart(oneCart);
      const failedChecks = onePreview.receipt.checks.map((c) =>
        c.rule === 'open' ? { ...c, passed: false, says: 'The kitchen is closed.' } : c,
      );
      const failedBill = billStream(oneCart, 'One dish here.', false, { checks: failedChecks });
      await replay(page, {
        'GET /api/language': { ok: true, language: lang },
        '/api/cart': { ok: true, ...oneCart },
        '/api/orders/preview': failedBill.preview,
        '/api/chat': failedBill.chat,
      });
      await page.setViewportSize({ width, height });
      await page.goto('/order');
      await page.locator('textarea').fill('one dish');
      await page.locator('.say form button[type=submit]').click();
      await expect(page.locator('.sheet .foot .live')).toBeVisible();
      await page.waitForTimeout(400);
      await checkLowBillLayout(page, width, height, lang);
      await expect(page.locator('.sheet .foot .low-checks-btn')).toContainText(lang === 'en' ? '4 of 5 checks passed' : '5లో 4 తనిఖీలు సరిపోయాయి');
      await expect(page.locator('.sheet .foot .low-fail')).toContainText(lang === 'en' ? 'The kitchen is closed' : 'వంటగది మూసి ఉంది');
      await page.unrouteAll({ behavior: 'ignoreErrors' });

      // 2. Group of 5 people (all 5 people scrollable, not stuck on person 1)
      const groupPreview = buildPreviewFromCart(groupCart, false, groupFriends);
      await replay(page, {
        'GET /api/language': { ok: true, language: lang },
        '/api/cart': { ok: true, ...groupCart },
        '/api/orders/preview': { ok: true, ...groupPreview },
        '/api/group': { ok: true, group: groupData },
      });
      await page.goto('/order');
      const showBill = page.getByRole('button', { name: /Show the bill|బిల్లు చూపించు/ });
      await expect(showBill).toBeVisible();
      // CartSheet check before showing the bill
      expect(await faults(page), `cart sheet at ${width}x${height} (${lang})`).toEqual([]);
      expect(await inView(page, '.sheet .foot .low-total')).toEqual([]);
      await showBill.tap();
      await expect(page.locator('.sheet .foot .live.ready')).toBeVisible();
      await page.waitForTimeout(400);
      await checkLowBillLayout(page, width, height, lang);
      await expect(page.locator('.sheet .person')).toHaveCount(5);
      await page.locator('.sheet .sheet-scroll').evaluate((el) => { el.scrollTop = el.scrollHeight; });
      await expect(page.locator('.sheet .person').last()).toContainText('Deepak');
      await page.unrouteAll({ behavior: 'ignoreErrors' });

      // 3. Second question (over budget)
      const overBill = billStream(eightCart, 'Over budget.', true);
      await replay(page, {
        'GET /api/language': { ok: true, language: lang },
        '/api/cart': { ok: true, ...eightCart },
        '/api/orders/preview': overBill.preview,
        'POST /api/orders': {
          ok: false,
          refusal: { code: 'SECOND_CONFIRMATION_NEEDED', message: 'again', confirmation_id: 'second', expires_at: new Date(Date.now() + 600_000).toISOString() },
        },
      });
      await page.goto('/order');
      const showOverBill = page.getByRole('button', { name: /Show the bill|బిల్లు చూపించు/ });
      await expect(showOverBill).toBeVisible();
      await showOverBill.tap();
      await expect(page.locator('.sheet .foot .live.ready')).toBeVisible();
      await page.locator('.sheet .foot .live.ready').tap();
      await expect(page.locator('.sheet .foot .second')).toBeVisible();
      await page.waitForTimeout(400);
      expect(await faults(page), `second question at ${width}x${height} (${lang})`).toEqual([]);
      expect(await inView(page, '.sheet .foot .second')).toEqual([]);
      expect(await inView(page, '.sheet .foot .low-total')).toEqual([]);
      expect(await inView(page, '.sheet .foot .live')).toEqual([]);
      await page.unrouteAll({ behavior: 'ignoreErrors' });
    }
  }
});
