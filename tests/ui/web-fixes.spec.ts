import { expect, test } from '@playwright/test';
import { buildBengaluruFiveResult, buildCartFromDish, buildMenuFor, buildOrderFromCart, buildPreviewFromCart, dishById } from './fixtures';
import { inView, MESSAGES, recorded, replay, setup, shoot, stream } from './helpers';

test.use({ ...setup });

test('W1: typed text stays while the guest is being made, and is sent once when Ask Genie is clicked', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  let releaseToken!: () => void;
  const tokenWait = new Promise<void>((resolve) => {
    releaseToken = resolve;
  });
  let tokenCalls = 0;
  let chatCalls = 0;
  const sentMessages: string[] = [];

  await page.route('**/api/eval/token', async (route) => {
    tokenCalls += 1;
    await tokenWait;
    return route.continue();
  });
  await page.route('**/api/chat', async (route) => {
    chatCalls += 1;
    const body = route.request().postDataJSON() as { message: string };
    sentMessages.push(body.message);
    return route.fulfill({
      headers: { 'content-type': 'text/event-stream; charset=utf-8', 'x-vercel-ai-ui-message-stream': 'v1' },
      body: stream({ type: 'text-start', id: 't' }, { type: 'text-delta', id: 't', delta: 'Here are five dishes.' }, { type: 'text-end', id: 't' }),
    });
  });

  await page.goto('/order');
  await page.getByRole('button', { name: /Bengaluru/ }).click();
  const box = page.locator('textarea');
  await box.fill('something spicy under 300');
  await page.getByRole('button', { name: 'Ask Genie' }).click();
  await expect(box).toHaveValue('something spicy under 300');
  releaseToken();

  await expect(page.locator('.it')).toHaveText('Here are five dishes.');
  await page.waitForTimeout(300);
  expect(tokenCalls).toBe(1);
  expect(chatCalls).toBe(1);
  expect(sentMessages).toEqual(['something spicy under 300']);
});

test('W1b: typed text while the guest is being made stays in the box when Ask Genie was not clicked yet', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  let releaseToken!: () => void;
  const tokenWait = new Promise<void>((resolve) => {
    releaseToken = resolve;
  });
  let chatCalls = 0;

  await page.route('**/api/eval/token', async (route) => {
    await tokenWait;
    return route.continue();
  });
  await page.route('**/api/chat', async (route) => {
    chatCalls += 1;
    return route.fulfill({
      headers: { 'content-type': 'text/event-stream; charset=utf-8', 'x-vercel-ai-ui-message-stream': 'v1' },
      body: stream({ type: 'text-start', id: 't' }, { type: 'text-delta', id: 't', delta: 'Done.' }, { type: 'text-end', id: 't' }),
    });
  });

  await page.goto('/order');
  const tokenDone = page.waitForResponse('**/api/eval/token');
  await page.getByRole('button', { name: /Bengaluru/ }).click();
  const box = page.locator('textarea');
  await box.fill('dosa in 30 minutes');
  releaseToken();
  await tokenDone;

  await expect(page.locator('.rule-list')).toBeVisible();
  await page.waitForTimeout(200);
  await expect(box).toHaveValue('dosa in 30 minutes');
  expect(chatCalls).toBe(0);
});

test('W2: Browse shows a working sentence after 3s and gives up with Try again after 12s', async ({ page }) => {
  test.setTimeout(30_000);
  await replay(page);
  await page.route('**/api/restaurants**', () => {
    // Intentionally leave pending so timeout triggers at 12s.
  });
  await page.goto('/browse');
  await expect(page.locator('.wait')).toBeVisible();
  await expect(page.getByText(/Still looking/i)).toHaveCount(0);
  await expect(page.getByText(/Still looking/i)).toBeVisible({ timeout: 5000 });
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible({ timeout: 12_000 });
});

test('W2b: a read-only GET retries once by itself, while orders, carts and messages never do', async ({ page }) => {
  const dish = dishById('D0618');
  const cart = buildCartFromDish(dish);
  const profile = (recorded.profile as { profile: Parameters<typeof buildMenuFor>[1] }).profile;
  const search = buildBengaluruFiveResult();
  const restId = search.restaurants[0]!.restaurant_id;
  let restCalls = 0;
  let cartPostCalls = 0;
  let orderPostCalls = 0;
  let chatCalls = 0;

  await replay(page, {
    '/api/cart': { ok: true, ...cart },
    '/api/orders/preview': { ok: true, ...buildPreviewFromCart(cart) },
    [`/api/restaurants/${restId}/menu`]: { ok: true, ...buildMenuFor(restId, profile) },
  });
  await page.route('**/api/restaurants?**', (route) => {
    restCalls += 1;
    if (restCalls === 1) return route.fulfill({ status: 500, json: { ok: false, refusal: { code: 'TEMPORARY_ERROR', message: 'busy' } } });
    return route.fulfill({ json: { ok: true, ...search } });
  });
  await page.goto('/browse');
  await expect(page.locator('.pick-row').first()).toBeVisible({ timeout: 5000 });
  expect(restCalls).toBe(2);

  await page.route('**/api/cart', (route) => {
    if (route.request().method() === 'POST') {
      cartPostCalls += 1;
      return route.fulfill({ status: 500, json: { ok: false, refusal: { code: 'TEMPORARY_ERROR', message: 'cart error' } } });
    }
    return route.fulfill({ json: { ok: true, ...cart } });
  });
  await page.locator('.sheet').getByRole('button', { name: /^Add / }).first().click();
  await expect(page.getByText('cart error')).toBeVisible();
  expect(cartPostCalls).toBe(1);

  await page.route('**/api/orders', (route) => {
    if (route.request().method() === 'POST') {
      orderPostCalls += 1;
      return route.fulfill({ status: 500, json: { ok: false, refusal: { code: 'TEMPORARY_ERROR', message: 'order error' } } });
    }
    return route.fulfill({ json: { ok: true, orders: [] } });
  });
  await page.route('**/api/chat', (route) => {
    chatCalls += 1;
    return route.abort();
  });
  await page.goto('/order');
  await page.locator('textarea').fill('dosa');
  await page.locator('.say form button[type=submit]').click();
  await expect(page.getByText('The connection broke')).toBeVisible();
  expect(chatCalls).toBe(1);

  await page.locator('.sheet').getByRole('button', { name: 'Show the bill' }).click();
  await page.locator('.sheet .foot .live.ready').click();
  await expect(page.getByText('I cannot say if it went through')).toBeVisible();
  expect(orderPostCalls).toBe(1);
});

test('W3: at 390x844 after each message, Read all and Start new are reachable and bill stays in view', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await replay(page);
  await page.goto('/order');
  for (const message of MESSAGES) {
    await page.locator('textarea').fill(message);
    await page.locator('.say form button[type=submit]').click();
    await expect(page.locator('.sheet .foot .live.ready')).toBeEnabled();
    await page.waitForTimeout(450);
    expect(await inView(page, '.fresh')).toEqual([]);
    const readAll = page.getByRole('button', { name: 'Read all' });
    await expect(readAll).toBeVisible();
    expect(await inView(page, 'button[aria-controls="full-answer"], .read-all')).toEqual([]);
    await readAll.click();
    await expect(page.locator('.it')).toContainText('Say yes when I should place it.');
    expect(await inView(page, '.it')).toEqual([]);
    expect(await inView(page, '.total')).toEqual([]);
    expect(await inView(page, '.checks li')).toEqual([]);
    expect(await inView(page, '.sheet .foot .live')).toEqual([]);
    await page.getByRole('button', { name: 'Show dishes' }).click();
  }
});

test('W4: dish cards at 844x390 and 1366x650 never cut name, kitchen, price, time, or drawing', async ({ page }) => {
  for (const [width, height] of [[1366, 650], [844, 390]] as const) {
    await page.setViewportSize({ width, height });
    await replay(page);
    await page.goto('/order');
    await page.locator('textarea').fill(MESSAGES[0]!);
    await page.locator('.say form button[type=submit]').click();
    await expect(page.locator('.sheet .foot .live.ready')).toBeEnabled();
    await page.waitForTimeout(450);

    const cards = page.locator('.fan .card');
    const count = await cards.count();
    expect(count).toBeGreaterThan(0);

    for (let i = 0; i < count; i += 1) {
      const card = cards.nth(i);
      const check = await card.evaluate((el) => {
        const nameEl = el.querySelector<HTMLElement>('.txt b')!;
        const placeEl = el.querySelector<HTMLElement>('.txt .place')!;
        const factsEl = el.querySelector<HTMLElement>('.txt .facts');
        const rowSpan = el.querySelector<HTMLElement>('.row > span');
        const pic = el.querySelector<HTMLElement>('.pic')!;
        const svg = pic.querySelector<SVGElement>('svg')!;
        const picBox = pic.getBoundingClientRect();
        const svgBox = svg.getBoundingClientRect();
        const visible = (node: HTMLElement | null) => Boolean(node && getComputedStyle(node).display !== 'none' && node.getBoundingClientRect().height > 0);
        const notClipped = (node: HTMLElement) => node.scrollWidth <= node.clientWidth + 1 && node.scrollHeight <= node.clientHeight + 1;
        return {
          nameVisible: visible(nameEl),
          nameCut: !notClipped(nameEl),
          placeVisible: visible(placeEl),
          placeCut: !notClipped(placeEl),
          priceTimeVisible: visible(factsEl) || visible(rowSpan),
          picHeight: picBox.height,
          svgInsidePic: svgBox.top >= picBox.top - 1 && svgBox.bottom <= picBox.bottom + 1 && svgBox.left >= picBox.left - 1 && svgBox.right <= picBox.right + 1,
        };
      });
      expect(check.nameVisible, `card ${i} at ${width}x${height} name visible`).toBe(true);
      expect(check.nameCut, `card ${i} at ${width}x${height} name cut`).toBe(false);
      expect(check.placeVisible, `card ${i} at ${width}x${height} kitchen visible`).toBe(true);
      expect(check.placeCut, `card ${i} at ${width}x${height} kitchen cut`).toBe(false);
      expect(check.priceTimeVisible, `card ${i} at ${width}x${height} price/time visible`).toBe(true);
      expect(check.picHeight, `card ${i} at ${width}x${height} pic height`).toBeGreaterThanOrEqual(40);
      expect(check.svgInsidePic, `card ${i} at ${width}x${height} drawing clipped`).toBe(true);
    }
    await page.unrouteAll({ behavior: 'ignoreErrors' });
  }
});

test('W5: at 1366x650 on /orders, Order this again is fully visible without scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 650 });
  // Four real dishes of one kitchen, so that the lines and the total belong together.
  const lines = ['D0618', 'D0602', 'D0605', 'D0603'].map((id) => buildCartFromDish(dishById(id), 2));
  const cart = { ...lines[0]!, items: lines.map(({ items }) => items[0]!), total: lines.reduce((sum, { total }) => sum + total, 0) };
  const { receipt } = buildPreviewFromCart(cart);
  const order = { ...buildOrderFromCart(cart, 'CANCELLED'), address: 'Flat 402, Indiranagar 12th Main, Bengaluru 560038' };
  await replay(page, {
    '/api/orders': { ok: true, orders: [order] },
    '/api/chat': stream({ type: 'data-receipt', data: { receipt_id: 'r1', expires_at: new Date(Date.now() + 600_000).toISOString(), receipt } }, { type: 'data-order', id: 'o', data: order }),
  });
  await page.goto('/orders');
  const again = page.getByRole('button', { name: 'Order this again' });
  await expect(again).toBeVisible();
  expect(await inView(page, '.stage .actions .btn')).toEqual([]);
});

test('W6: signed-out visitor finds Log in on Order and Profile on phones, and Log out is visible at 1536x775', async ({ page }) => {
  for (const [width, height] of [[390, 844], [844, 390]] as const) {
    await page.setViewportSize({ width, height });
    for (const path of ['/order', '/profile'] as const) {
      await page.goto(path);
      const login = page.getByRole('link', { name: 'Log in' }).first();
      await expect(login, `${path} at ${width}x${height}`).toBeVisible();
      expect(await inView(page, path === '/order' ? '.sheet a[href="/login"]' : '.stage a[href="/login"]'), `${path} at ${width}x${height}`).toEqual([]);
    }
  }

  await page.setViewportSize({ width: 1536, height: 775 });
  const user = { id: 'u-w6', name: 'Ada', email: 'ada-w6@example.com', isAnonymous: false };
  await replay(page, {
    '/api/auth/get-session': { user, session: { id: 's-w6', userId: 'u-w6', expiresAt: '2099-01-01T00:00:00Z' } },
  });
  await page.addInitScript(() => localStorage.removeItem('twiggy_guest_token'));
  await page.goto('/profile');
  const logout = page.getByRole('button', { name: 'Log out' });
  await expect(logout).toBeVisible();
  expect(await inView(page, '.later .actions button')).toEqual([]);
});

test('W7: Browse filters on phones do not hide off-screen, and rating option fits at 1366x650', async ({ page, request }) => {
  const { token } = await (await request.post('/api/eval/token', { data: { city: 'Bengaluru', diet: 'nonveg', allergens: [], budget: 500 } })).json() as { token: string };
  await page.addInitScript((key) => localStorage.setItem('twiggy_guest_token', key), token);
  for (const [width, height] of [[390, 844], [844, 390]] as const) {
    await page.setViewportSize({ width, height });
    await page.goto('/browse');
    await expect(page.locator('.pick-row').first()).toBeVisible();
    for (const label of ['Cuisine', 'Price of a dish', 'Rating', 'Arrival']) {
      const box = await page.getByLabel(label).boundingBox();
      expect(box, `${label} at ${width}x${height}`).not.toBeNull();
      expect(box!.x + box!.width, `${label} right edge at ${width}x${height}`).toBeLessThanOrEqual(width + 1);
    }
  }

  await page.setViewportSize({ width: 1366, height: 650 });
  await page.goto('/browse');
  const rating = page.getByLabel('Rating');
  await expect(rating.locator('option[value="4.5"]')).toHaveText('4.5 and up');
  await rating.selectOption('4.5');
  const fits = await rating.evaluate((el) => {
    const select = el as HTMLSelectElement;
    const text = select.selectedOptions[0]?.text ?? '';
    const style = getComputedStyle(select);
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d')!;
    ctx.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    const textWidth = ctx.measureText(text).width;
    const available = select.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    return textWidth <= available + 1;
  });
  expect(fits, '4.5 and up fits inside select without ellipsis').toBe(true);
});

test('W8: after Log out with a dish in cart, no authenticated call or 401 goes out', async ({ page }) => {
  const email = `w8-${Date.now()}@example.com`;
  await page.goto('/signup');
  await page.getByLabel('Your name').fill('Ada');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill('a long password');
  await page.getByRole('button', { name: 'Create my account' }).click();
  await page.waitForURL('**/profile');
  await page.getByLabel('City').selectOption('Bengaluru');
  await page.getByRole('button', { name: 'Save my rules' }).click();
  await expect(page.getByText(/^Saved at/)).toBeVisible();

  await page.getByRole('link', { name: 'Browse' }).click();
  await page.getByRole('button', { name: 'Open now' }).click();
  await page.locator('.sheet').getByRole('button', { name: /^Add / }).first().click();
  await expect(page.locator('.sheet .qty').first()).toBeVisible();

  await page.getByRole('link', { name: 'Profile' }).click();
  const afterLogout: { url: string; status: number }[] = [];
  let signedOut = false;
  page.on('response', (res) => {
    const url = res.url();
    if (url.includes('/api/auth/sign-out')) {
      signedOut = true;
      return;
    }
    if (signedOut && url.includes('/api/')) {
      afterLogout.push({ url: new URL(url).pathname, status: res.status() });
    }
  });

  await page.getByRole('button', { name: 'Log out' }).click();
  await page.waitForURL((url) => url.pathname === '/order');
  await page.waitForTimeout(500);

  const authOnly = afterLogout.filter(({ url }) => !url.startsWith('/api/auth/') && !url.startsWith('/api/choices'));
  expect(authOnly, `unexpected calls after logout: ${JSON.stringify(afterLogout)}`).toEqual([]);
  expect(afterLogout.filter(({ status }) => status === 401)).toEqual([]);
});

test('W9: stranger typing the brief sentence without a city and with model off keeps text and sees clear next steps', async ({ page }) => {
  const sentence = "order something spicy under ₹300 that arrives in 30 minutes, no peanuts, I'm vegetarian";
  for (const [width, height] of [[1536, 775], [390, 844], [844, 390]] as const) {
    await page.setViewportSize({ width, height });
    await page.goto('/order');
    await page.evaluate(() => localStorage.removeItem('twiggy_guest_token'));
    await page.reload();
    const box = page.locator('textarea');
    await box.fill(sentence);
    await page.getByRole('button', { name: 'Ask Genie' }).click();
    await expect(page.getByText('One thing first: where are you? Tap your city and I start.')).toBeVisible();
    await expect(box).toHaveValue(sentence);

    await page.getByRole('button', { name: /Bengaluru/ }).click();
    await expect(page.getByText('I cannot think right now')).toBeVisible({ timeout: 8000 });
    await expect(page.locator('.talk .me')).toContainText(sentence);
    await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Pick by hand' })).toHaveAttribute('href', '/browse');
  }
});

test('a guest whose sign-up got no answer comes in by the login, and the peanut rule comes along', async ({ page, request }) => {
  const [email, password] = [`w8-${Date.now()}@example.com`, 'a long password'];
  const { token } = await (await request.post('/api/eval/token', { data: { city: 'Bengaluru', diet: 'veg', allergens: ['peanut'], budget: 500 } })).json() as { token: string };
  await request.post('/api/auth/sign-up/email', { data: { name: 'Ada', email, password } }); // the server made the account, the page never heard of it
  await page.addInitScript((key) => { if (!sessionStorage.getItem('begun')) localStorage.setItem('twiggy_guest_token', key); sessionStorage.setItem('begun', '1'); }, token);
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.locator('form').getByRole('button', { name: 'Log in' }).click();
  await page.waitForURL((url) => url.pathname === '/order');
  await expect.poll(() => page.evaluate(() => localStorage.getItem('twiggy_guest_token'))).toBeNull();
  const own = await page.evaluate(async () => (await fetch('/api/profile')).json() as Promise<{ profile: object }>);
  expect(own.profile).toMatchObject({ city: 'Bengaluru', diet: 'veg', allergens: ['peanut'], budget: 500 });
});

test('after a logout the same person can come back in another tab, and this one follows', async ({ page, context }) => {
  const [email, password] = [`w8-${Date.now()}@example.com`, 'a long password'];
  await page.goto('/signup');
  await page.getByLabel('Your name').fill('Ada');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Create my account' }).click();
  await page.waitForURL('**/profile');
  await page.getByRole('button', { name: 'Log out' }).click();
  await page.waitForURL((url) => url.pathname === '/order');
  await expect(page.getByText('Your account')).toHaveCount(0);
  await context.request.post('/api/auth/sign-in/email', { data: { email, password }, headers: { origin: new URL(page.url()).origin } });
  await expect(async () => {
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await expect(page.getByText('Your account')).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 20_000 });
});

test('a new login in another tab counts here, also when this tab never saw the old one end', async ({ page, context }) => {
  const [email, password] = [`w8-${Date.now()}@example.com`, 'a long password'];
  await page.goto('/signup');
  await page.getByLabel('Your name').fill('Ada');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  // The tests before have signed up as well, and only three may in ten seconds.
  await expect(async () => {
    await page.getByRole('button', { name: 'Create my account' }).click({ timeout: 1_000 });
    await page.waitForURL('**/profile', { timeout: 2_500 });
  }).toPass({ timeout: 20_000 });
  await expect(page.getByRole('button', { name: 'Log out' })).toBeVisible();
  let backIn = () => {};
  const newLogin = new Promise<void>((done) => { backIn = done; });
  await page.route('**/api/auth/get-session*', async (route) => { await newLogin; await route.continue(); }); // the look after the logout is slow
  await page.getByRole('button', { name: 'Log out' }).click();
  await page.waitForURL((url) => url.pathname === '/order');
  await expect(page.getByText('Your account')).toHaveCount(0);
  const login = await context.request.post('/api/auth/sign-in/email', { data: { email, password }, headers: { origin: new URL(page.url()).origin } });
  expect(login.status()).toBe(200);
  backIn();
  await expect(page.getByText('Your account')).toBeVisible();
});

test('Read all stands only beside an answer that is really cut', async ({ page }) => {
  const question = (options: string[]) => ({ '/api/chat': stream({ type: 'data-question', data: { kind: 'clarify', question: 'What do you feel like eating?', options } }) });
  for (const [width, height] of [[1536, 775], [390, 844], [844, 390]] as const) {
    await page.setViewportSize({ width, height });
    for (const options of [[], ['Dosa', 'Biryani']]) {
      await replay(page, question(options));
      await page.goto('/order');
      await page.locator('textarea').fill('something nice');
      await page.locator('.say form button[type=submit]').click();
      await expect(page.locator('.it')).toHaveText('What do you feel like eating?');
      await page.waitForTimeout(300);
      await expect(page.locator('.read-all'), `${options.length} options at ${width}x${height}`).toHaveCount(0);
      expect(await inView(page, '.it')).toEqual([]);
      await page.unrouteAll({ behavior: 'ignoreErrors' });
    }
  }
});

test('the note about the kitchen begins with the food, on a bill of the real server', async ({ page, request }) => {
  const { token } = await (await request.post('/api/eval/token', { data: { city: 'Bengaluru', diet: 'veg', allergens: ['peanut'], budget: 500 } })).json() as { token: string };
  expect((await request.post('/api/cart', { headers: { authorization: `Bearer ${token}` }, data: { dish_id: 'D2707', quantity: 1 } })).ok()).toBe(true);
  await page.addInitScript((value) => localStorage.setItem('twiggy_guest_token', value), token);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/order');
  await page.getByRole('button', { name: 'Show the bill', exact: true }).click();
  await expect(page.locator('.note summary')).toHaveText(/^Peanut: this kitchen also cooks with it/);
  for (const [width, height] of [[390, 844], [844, 390]] as const) {
    await page.setViewportSize({ width, height });
    expect(await inView(page, '.note summary'), `${width}x${height}`).toEqual([]);
  }
  await shoot(page, 'order-20-kitchen-note');
});
