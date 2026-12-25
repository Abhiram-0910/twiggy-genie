import { expect, type Page, test } from '@playwright/test';
import { catalog, buildCartFromDish, buildMenuFor, buildOrderFromCart, buildPreviewFromCart, rulesFor } from './fixtures';
import { faults, inView, recorded, replay, setup, shoot, stream } from './helpers';

// The worst that real people and the limits of the server allow: names of 40 letters in five scripts, ten friends,
// 20 of one dish, the longest dish names, an address of 200 letters, 50 orders. Every size must hold it.
test.use({ ...setup, viewport: { width: 1536, height: 775 } });
test.describe.configure({ mode: 'parallel' });

const SIZES = [[1536, 775], [1024, 768], [390, 844], [844, 390], [320, 568], [768, 388]] as const; // the last is a laptop at 200 % zoom
const FRIENDS = ['Aleksandra Wiśniewska-Kowalczyk', 'J', 'Đặng Thị Ngọc Hân', 'Wolfeschlegelsteinhausenbergerdorffvoral', 'నాగ వెంకట సత్యనారాయణ మూర్తి', 'نور الهدى عبد الرحمن', '王秀英', "Seán O'Brien-Ó Súilleabháin", 'लक्ष्मी नारायण चतुर्वेदी', 'dana'];
const longest = [...catalog.dishes].filter(({ restaurant_id }) => catalog.restaurants.some(({ id, is_open }) => id === restaurant_id && is_open)).sort((a, b) => b.name.length - a.name.length)[0]!;
const kitchen = catalog.dishes.filter(({ restaurant_id }) => restaurant_id === longest.restaurant_id);
const lineOf = (dish: typeof longest, quantity: number) => buildCartFromDish(dish, quantity).items[0]!;
const items = kitchen.map((dish) => lineOf(dish, 20));
const total = items.reduce((sum, { line_total }) => sum + line_total, 0);
const cart = { ...buildCartFromDish(longest), items, item_count: items.length * 20, total };
const people = ['Host', ...FRIENDS].map((name, number) => {
  const lines = items.filter((_, i) => i % 11 === number);
  const rules = rulesFor(kitchen.filter((_, i) => i % 11 === number));
  return { number, label: number ? `Friend ${number}` : 'Host', name: number ? name : null, lines, total: lines.reduce((sum, { line_total }) => sum + line_total, 0), rules: number ? { ...rules, unlabelled_allergies: ['mustard', 'sesame'] } : null };
});
const group = { restaurant: cart.restaurant, people, total, expires_at: new Date(Date.now() + 600_000).toISOString() };
const profile = (recorded.profile as { profile: Parameters<typeof buildMenuFor>[1] }).profile;
const address = `Flat 1204, Sri Venkateswara Residency, ${'Wolfeschlegelsteinhausenbergerdorff'.repeat(3)}, Outer Ring Road, Bengaluru 560103`.slice(0, 200);
const wide = { ...profile, address: { text: address, lat: null, lng: null }, budget: 100_000, unlabelled_allergies: ['mustard', 'Wolfeschlegelsteinhausenbergerdorffvoral', 'sesame', 'మామిడి'] };

async function holds(page: Page, name: string, ...always: string[]) {
  await shoot(page, name);
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(400);
    expect.soft(await faults(page), `${name} at ${width}x${height}`).toEqual([]);
    for (const selector of always) expect.soft(await inView(page, selector), `${name} at ${width}x${height}`).toEqual([]);
  }
}
// With friends the server puts their number behind the name of a dish.
const shared = { ...cart, items: people.flatMap(({ number, lines }) => lines.map((line) => ({ ...line, name: number ? `${line.name} (Friend ${number})` : line.name }))) };
const friends = Object.fromEntries(people.flatMap(({ number, rules }) => (rules ? [[number, rules]] : [])));
const billFor = (cart: typeof shared) => stream({ type: 'data-cart', id: 'cart', data: cart }, { type: 'data-receipt', data: { receipt_id: 'r1', expires_at: group.expires_at, receipt: buildPreviewFromCart(cart, true, friends).receipt } }, { type: 'text-start', id: 't' }, { type: 'text-delta', id: 't', delta: 'Everything your friends chose is in the cart. '.repeat(12) }, { type: 'text-end', id: 't' });

for (const [name, filled, over] of [['alone', cart, {}], ['by-person', shared, { '/api/group': { ok: true, group } }]] as const) {
  test(`a bill of ${items.length} dishes, 20 of each, ${name}: total, checks and yes stay`, async ({ page }) => {
    await replay(page, { '/api/chat': billFor(filled), '/api/cart': { ok: true, ...filled }, '/api/profile': { ok: true, profile: wide }, ...over });
    await page.goto('/order');
    await page.locator('textarea').fill('everything, twenty times. '.repeat(8));
    await page.locator('.say form button[type=submit]').click();
    await expect(page.locator('.sheet .foot .live.ready')).toBeVisible();
    await expect(page.locator('.checks')).not.toContainText(/fits an? veg diet/); // there is chicken on it
    await holds(page, `worst-bill-${name}`, '.sheet .foot .live', '.sheet .total', '.sheet .checks li');
  });
}

test('a group of ten friends with names of every kind, first without the menu', async ({ page }) => {
  const menu = `/api/restaurants/${longest.restaurant_id}/menu`;
  const answers: Record<string, object | null> = { '/api/group': { ok: true, group }, '/api/cart': { ok: true, ...shared }, [menu]: null };
  await replay(page, answers);
  await page.goto('/group');
  await expect(page.getByText('The menu did not open')).toBeVisible();
  answers[menu] = { ok: true, ...buildMenuFor(longest.restaurant_id, profile) };
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.locator('.stage .d').first()).toBeVisible();
  await expect(page.locator('.who')).toHaveCount(11);
  await holds(page, 'worst-group', '.sheet .total');
});

test('fifty orders, the longest names and address', async ({ page }) => {
  const states = ['PLACED', 'DELIVERED', 'CANCELLED', 'DELIVERED'] as const;
  const orders = Array.from({ length: 50 }, (_, i) => ({
    ...buildOrderFromCart(cart, states[i] ?? 'DELIVERED'), order_id: `ord_${String(i).padStart(4, 'W')}XmZkW7AonJ2CHnz-SlDosxh28em6k`, eta_minutes: 95,
    placed_at: new Date(Date.now() - i * 9 * 86_400_000).toISOString(), address,
  }));
  await replay(page, { '/api/orders': { ok: true, orders }, [`/api/orders/${orders[0]!.order_id}/bill`]: { ok: true, people } });
  await page.goto('/orders');
  await expect(page.locator('.sheet button.pick-row, .sheet .pick-row')).toHaveCount(50);
  await holds(page, 'worst-orders');
});

test('a profile filled to every limit, of an account with a long address of mail', async ({ page }) => {
  const user = { id: 'u', name: 'Wolfeschlegelsteinhausenbergerdorffvoral', email: 'bartholomew.fitzgerald@northwind-industries-holdings.example.com', isAnonymous: false };
  await replay(page, { '/api/profile': { ok: true, profile: wide }, '/api/auth/get-session': { user, session: { id: 's', userId: 'u', expiresAt: '2099-01-01T00:00:00Z' } } });
  await page.addInitScript(() => localStorage.removeItem('twiggy_guest_token'));
  await page.goto('/profile');
  await expect(page.getByText(user.email)).toBeVisible();
  await expect(page.locator('#budget')).toHaveValue('100000');
  await holds(page, 'worst-profile');
});
