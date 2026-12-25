import { expect, type Page, test } from '@playwright/test';
import { catalog, buildCartFromDish, buildMenuFor, buildPreviewFromCart, rulesFor } from './fixtures';
import { recorded, replay, setup, stream } from './helpers';

// Faults that only the eye saw: cut commas, letters cut by an edge, a person cut in half, words that run together, specks.
test.use({ ...setup, viewport: { width: 1536, height: 775 } });
test.describe.configure({ mode: 'parallel' });

const SIZES = [[844, 390], [390, 844], [1536, 775], [1024, 768]] as const;
const kitchen = catalog.dishes.filter(({ restaurant_id }) => restaurant_id === 'R025').slice(0, 12);
const items = kitchen.map((dish) => buildCartFromDish(dish, 20).items[0]!);
const total = items.reduce((sum, { line_total }) => sum + line_total, 0);
const cart = { ...buildCartFromDish(kitchen[0]!), items, item_count: items.length * 20, total };
const people = [null, 'Aleksandra Wiśniewska-Kowalczyk', 'నాగ వెంకట సత్యనారాయణ మూర్తి', 'Ada'].map((name, number) => {
  const own = (_: unknown, i: number) => i % 4 === number;
  const lines = items.filter(own);
  return { number, label: number ? `Friend ${number}` : 'Host', name, lines, total: lines.reduce((sum, line) => sum + line.line_total, 0), rules: number ? { ...rulesFor(kitchen.filter(own)), unlabelled_allergies: ['mustard'] } : null };
});
const group = { restaurant: cart.restaurant, people, total, expires_at: new Date(Date.now() + 600_000).toISOString() };
const profile = (recorded.profile as { profile: Parameters<typeof buildMenuFor>[1] }).profile;

const pages = {
  bill: async (page: Page) => {
    const { receipt, expires_at } = buildPreviewFromCart(cart, true);
    await replay(page, { '/api/cart': { ok: true, ...cart }, '/api/chat': stream({ type: 'data-cart', id: 'cart', data: cart }, { type: 'data-receipt', data: { receipt_id: 'r1', expires_at, receipt } }) });
    await page.goto('/order');
    await page.locator('textarea').fill('everything');
    await page.locator('.say form button[type=submit]').click();
    await expect(page.locator('.sheet .foot .live.ready')).toBeVisible();
  },
  group: async (page: Page) => {
    await replay(page, { '/api/cart': { ok: true, ...cart }, '/api/group': { ok: true, group }, '/api/restaurants/R025/menu': { ok: true, ...buildMenuFor('R025', profile) } });
    await page.goto('/group');
    await expect(page.locator('.sheet .who')).toHaveCount(people.length);
  },
};

/** The largest difference of one pixel between two pictures, 0 to 255. */
const farthest = (page: Page, ...pictures: Buffer[]) => page.evaluate(async (encoded) => {
  const [one, two] = await Promise.all(encoded.map(async (data) => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height });
    const pen = canvas.getContext('2d')!;
    pen.drawImage(image, 0, 0);
    return pen.getImageData(0, 0, image.width, image.height).data;
  }));
  return one!.reduce((most, value, i) => Math.max(most, Math.abs(value - two![i]!)), 0);
}, pictures.map((picture) => picture.toString('base64')));

for (const [name, open] of Object.entries(pages)) {
  test(`${name}: no ink of the large total is cut, commas too`, async ({ page }) => {
    await open(page);
    for (const [width, height] of SIZES) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(700);
      const box = (await page.locator('.sheet .total').boundingBox())!;
      const number = (await page.locator('.sheet .total .roll').boundingBox())!;
      expect.soft(number.x + number.width, `${name} at ${width}x${height}: the last digit`).toBeLessThanOrEqual(box.x + box.width + 1);
      const clip = { x: box.x, y: box.y - 12, width: box.width, height: box.height + 24 };
      const shown = await page.screenshot({ clip });
      expect(await page.locator('.sheet .total .roll > span[aria-hidden]').evaluateAll((signs) => signs.map((sign) => sign.textContent).filter((text) => text === ',').length)).toBeGreaterThan(0);
      // The same number with nothing clipped: only the digit that shows stays, and every box lets its ink out.
      const free = await page.addStyleTag({ content: '.total .roll, .total .roll span:not(.vh) { overflow: visible !important }' });
      await page.locator('.sheet .total .roll').evaluate((roll) => {
        for (const digits of roll.querySelectorAll('i')) {
          const shownDigit = Math.round(parseFloat(digits.style.translate.split(' ')[1] ?? '0') / -10);
          [...digits.children].forEach((digit, i) => { (digit as HTMLElement).style.visibility = i === shownDigit ? '' : 'hidden'; });
        }
      });
      const whole = await page.screenshot({ clip });
      // Smoothing of an edge changes a pixel by up to 50 of 255, ink that is cut or that leaks in by 130 and more.
      expect.soft(await farthest(page, shown, whole), `${name} at ${width}x${height}`).toBeLessThan(90);
      await free.evaluate((style) => (style as HTMLElement).remove());
      await page.locator('.sheet .total .roll em').evaluateAll((digits) => digits.forEach((digit) => { (digit as HTMLElement).style.visibility = ''; }));
    }
  });

  test(`${name}: a list that goes on fades, and its last row comes out whole`, async ({ page }) => {
    await open(page);
    const list = page.locator('.sheet .scroll').first();
    for (const [width, height] of SIZES) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(300);
      const { fade, end, more } = await list.evaluate((el) => {
        el.scrollTop = 0;
        const more = el.scrollHeight > el.clientHeight + 1;
        el.scrollTop = el.scrollHeight;
        const last = [...el.querySelectorAll('.line, .who')].at(-1)!.getBoundingClientRect().bottom;
        const style = getComputedStyle(el);
        el.scrollTo(0, 0);
        return { more, fade: style.maskImage, end: el.getBoundingClientRect().bottom - last - parseFloat(style.paddingBottom) };
      });
      expect(more, 'the list must be longer than its box').toBe(true);
      expect.soft(fade, `${name} at ${width}x${height}`).toContain('gradient');
      expect.soft(end, `${name} at ${width}x${height}`).toBeGreaterThanOrEqual(-1);
    }
  });
}

test('group: one whole person is readable, and of the next one the name, the price and the button', async ({ page }) => {
  await pages.group(page);
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(300);
    const cut = await page.locator('.sheet .scroll').evaluate((list) => {
      const end = list.getBoundingClientRect().bottom - parseFloat(getComputedStyle(list).paddingBottom);
      const [first, second] = list.querySelectorAll('.who');
      const parts = { 'the first person': first!, 'the second name': second!.querySelector('div > b')!, 'the price': second!.querySelector(':scope > b')!, 'the button': second!.querySelector('button')! };
      return Object.entries(parts).flatMap(([part, el]) => { const over = Math.round(el.getBoundingClientRect().bottom - end); return over > 1 ? [`${part} is ${over} px too low`] : []; });
    });
    expect.soft(cut, `${width}x${height}`).toEqual([]);
  }
});

test('a floating label keeps the spaces between its words', async ({ page }) => {
  await replay(page);
  await page.goto('/profile');
  const label = page.locator('label[for=budget]');
  await expect(label).toBeVisible();
  // Letters on whole pixels make a space one pixel narrower or wider. Then the line differs from its measure in large type.
  const wrong = await page.locator('label[for=budget], .sheet small, .sheet .btn .lbl').evaluateAll((all) => all.flatMap((el) => {
    const text = [...el.childNodes].find((node) => node.nodeType === 3 && node.textContent!.includes(' '));
    if (!text) return [];
    const { fontSize, scale } = getComputedStyle(el);
    return [...text.textContent!.matchAll(/(?<=\w) (?=\w)/g)].map(({ index }) => {
      const range = document.createRange();
      range.setStart(text, index);
      range.setEnd(text, index + 1);
      return { text: text.textContent!.slice(index - 3, index + 6), space: range.getBoundingClientRect().width / (parseFloat(fontSize) * (Number(scale) || 1)) };
    }).filter(({ space }) => space > 0); // 0 where a line ends
  }));
  const [first] = wrong;
  expect(wrong.length).toBeGreaterThan(1);
  for (const { text, space } of wrong) expect.soft(Math.abs(space - first!.space), `${text}: ${space}`).toBeLessThan(.02);
});

test('steps that have not begun show no speck of the bar', async ({ page }) => {
  const order = recorded.order as { order_id: string };
  await replay(page, { '/api/orders': { ok: true, orders: [order] } });
  await page.goto('/orders');
  const bar = page.locator('.prog').first();
  await expect(bar).toBeVisible();
  await page.waitForTimeout(900);
  const open = bar.locator('i:not(.on)');
  const count = await open.count();
  expect(count).toBeGreaterThan(0);
  const before = await bar.screenshot();
  await page.addStyleTag({ content: '.prog i:not(.on)::after { display: none !important }' });
  expect(before.equals(await bar.screenshot())).toBe(true);
});
