import { expect, test } from '@playwright/test';
import type { Profile, Suggestions } from '../../src/contract';
import {
  buildBengaluruFiveResult,
  buildCartFromDish,
  buildPreviewFromCart,
  dishById,
  findCachedChromium,
  restaurantById,
  toDishCard,
  toRestaurantCard,
} from './fixtures';

const executablePath = findCachedChromium();
if (executablePath) {
  test.use({ launchOptions: { executablePath } });
}

const BASE_PROFILE: Profile = {
  city: 'Bengaluru',
  diet: 'veg',
  allergens: ['peanut'],
  unlabelled_allergies: [],
  budget: 500,
  address: null,
};

const STREAM_HEADERS = {
  'content-type': 'text/event-stream',
  'cache-control': 'no-cache',
  'x-vercel-ai-ui-message-stream': 'v1',
};

function sseBody(chunks: unknown[]): string {
  return [...chunks.map((c) => `data: ${JSON.stringify(c)}\n\n`), 'data: [DONE]\n\n'].join('');
}

test('Part C voice: English/Hindi/Telugu, transcript in box before send, read aloud, spoken yes points to Yes button, and unsupported fallback', async ({ page }) => {
  const dish = dishById('D0618');
  const cart = buildCartFromDish(dish, 1);
  const preview = buildPreviewFromCart(cart, false);
  const sentBodies: Array<{ message: string; spoken?: boolean; receipt_id?: string }> = [];

  await page.route('**/api/profile', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, profile: BASE_PROFILE }) }),
  );
  await page.route('**/api/cart', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, restaurant: null, items: [], item_count: 0, total: 0 }) }),
  );
  await page.route('**/api/chat', async (route) => {
    const body = route.request().postDataJSON() as { message: string; spoken?: boolean; receipt_id?: string };
    sentBodies.push(body);
    return route.fulfill({
      status: 200,
      headers: STREAM_HEADERS,
      body: sseBody([
        { type: 'start', messageId: 'm-voice' },
        { type: 'data-receipt', id: 'r-voice', data: { receipt_id: 'rcpt_voice_1', expires_at: preview.expires_at, receipt: preview.receipt } },
        { type: 'text-start', id: 'tv' },
        { type: 'text-delta', id: 'tv', delta: `Found ${dish.name} for ₹${dish.price}. Tap Yes to order.` },
        { type: 'text-end', id: 'tv' },
        { type: 'finish', finishReason: 'stop' },
      ]),
    });
  });

  // 1. Browser without SpeechRecognition says so honestly
  await page.addInitScript(() => {
    delete (window as unknown as { SpeechRecognition?: unknown }).SpeechRecognition;
    delete (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition;
  });
  await page.goto('/chat');
  await expect(page.getByText('Voice input is unavailable in this browser.')).toBeVisible();

  // 2. Browser with SpeechRecognition + speechSynthesis
  await page.addInitScript(() => {
    const spokenOut: Array<{ text: string; lang: string }> = [];
    (window as unknown as { __spokenOut?: typeof spokenOut }).__spokenOut = spokenOut;
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: {
        cancel() {},
        speak(u: { text: string; lang: string }) {
          spokenOut.push({ text: u.text, lang: u.lang });
        },
      },
    });
    class FakeUtterance {
      text: string;
      lang = 'en-IN';
      constructor(text: string) {
        this.text = text;
      }
    }
    Object.defineProperty(window, 'SpeechSynthesisUtterance', {
      configurable: true,
      value: FakeUtterance,
    });

    class FakeSpeechRecognition {
      lang = 'en-IN';
      interimResults = true;
      maxAlternatives = 1;
      continuous = false;
      onresult: ((e: unknown) => void) | null = null;
      onerror: ((e: unknown) => void) | null = null;
      onend: (() => void) | null = null;
      start() {
        (window as unknown as { __lastRec?: FakeSpeechRecognition }).__lastRec = this;
      }
      stop() {
        this.onend?.();
      }
      abort() {}
      emit(transcript: string) {
        this.onresult?.({ results: [[{ transcript }]] });
        this.onend?.();
      }
    }
    (window as unknown as { SpeechRecognition?: unknown }).SpeechRecognition = FakeSpeechRecognition;
  });

  await page.goto('/chat');
  const langSelect = page.getByLabel('Voice:');
  await expect(langSelect).toBeVisible();
  await expect(langSelect.locator('option')).toHaveText(['English', 'Hindi', 'Telugu']);

  // Switch to Hindi, speak -> transcript sits in #chat-prompt BEFORE sending
  await langSelect.selectOption('hi-IN');
  await page.getByRole('button', { name: 'Speak' }).click();
  await page.evaluate(() => {
    const rec = (window as unknown as { __lastRec?: { lang: string; emit: (t: string) => void } }).__lastRec;
    if (!rec || rec.lang !== 'hi-IN') throw new Error('Expected hi-IN recognition');
    rec.emit('तीखा डोसा 300 के अंदर');
  });
  await expect(page.locator('#chat-prompt')).toHaveValue('तीखा डोसा 300 के अंदर');
  expect(sentBodies.length).toBe(0);

  // User submits -> sends with spoken: true
  await page.getByRole('button', { name: 'Send' }).click();
  await expect.poll(() => sentBodies.length).toBe(1);
  expect(sentBodies[0]).toMatchObject({ message: 'तीखा डोसा 300 के अंदर', spoken: true });

  // Genie sentence can be read aloud
  const readBtn = page.getByRole('button', { name: 'Read aloud' });
  await expect(readBtn).toBeVisible();
  await readBtn.click();
  const spokenOut = await page.evaluate(() => (window as unknown as { __spokenOut?: Array<{ text: string }> }).__spokenOut);
  expect(spokenOut?.[0]?.text).toContain(dish.name);

  // Spoken "yes" in Telugu (అవును) NEVER orders and focuses the Yes button
  await langSelect.selectOption('te-IN');
  await page.getByRole('button', { name: 'Speak' }).click();
  await page.evaluate(() => {
    const rec = (window as unknown as { __lastRec?: { lang: string; emit: (t: string) => void } }).__lastRec;
    if (!rec || rec.lang !== 'te-IN') throw new Error('Expected te-IN recognition');
    rec.emit('అవును');
  });
  await page.getByRole('button', { name: 'Send' }).click();
  expect(sentBodies.length).toBe(1);
  await expect(page.getByText(/A spoken yes never places an order/i)).toBeVisible();
  await expect(page.getByRole('button', { name: /Yes, place order/i })).toBeFocused();
});

test('Part C suggestions: Your usual and time-of-day buttons sit above the box and add to cart', async ({ page }) => {
  const dishUsual = dishById('D0618');
  const dishNow = dishById('D2114');
  const restUsual = restaurantById(dishUsual.restaurant_id);
  const restNow = restaurantById(dishNow.restaurant_id);
  const addedDishIds: string[] = [];

  const suggestions: Suggestions = {
    usual: [
      {
        dish: toDishCard(dishUsual),
        restaurant: toRestaurantCard(restUsual),
        times: 3,
        quantity: 1,
        last_ordered_at: new Date().toISOString(),
      },
    ],
    not_today: [],
    now: {
      hour: 13,
      meal: 'lunch',
      says: 'It is 1 pm in India. These suit lunch and fit your rules.',
      dishes: [
        {
          dish: { ...toDishCard(dishNow), eta_minutes: dishNow.prep_minutes + 7 },
          restaurant: toRestaurantCard(restNow),
        },
      ],
    },
  };

  await page.route('**/api/profile', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, profile: BASE_PROFILE }) }),
  );
  await page.route('**/api/suggestions', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, ...suggestions }) }),
  );
  await page.route('**/api/cart', (route) => {
    if (route.request().method() === 'POST') {
      const body = route.request().postDataJSON() as { dish_id: string };
      addedDishIds.push(body.dish_id);
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ok: true, ...buildCartFromDish(dishById(body.dish_id), 1) }),
      });
    }
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ok: true, restaurant: null, items: [], item_count: 0, total: 0 }),
    });
  });

  await page.goto('/chat');
  const bar = page.getByTestId('suggestions-bar');
  await expect(bar).toBeVisible();
  const usualBtn = bar.getByRole('button', { name: `Your usual: ${dishUsual.name} (₹${dishUsual.price})` });
  const nowBtn = bar.getByRole('button', { name: `Lunch pick: ${dishNow.name} (₹${dishNow.price})` });
  await expect(usualBtn).toBeVisible();
  await expect(nowBtn).toBeVisible();

  // Positioned above the #chat-prompt input box
  const barBox = await bar.boundingBox();
  const inputBox = await page.locator('#chat-prompt').boundingBox();
  expect(barBox!.y + barBox!.height).toBeLessThanOrEqual(inputBox!.y + 1);

  await usualBtn.click();
  await expect.poll(() => addedDishIds[0]).toBe(dishUsual.id);
});

test('Part C group order: host creates link, friend joins via #hash with own diet/allergens, adds dish, and both see who ordered what', async ({ browser }) => {
  // 1. Host starts guest session, adds a dish, and starts group order on real server API
  const hostContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const hostPage = await hostContext.newPage();

  const searchResult = buildBengaluruFiveResult();
  const firstRestId = searchResult.restaurants[0]!.restaurant_id;
  const firstDishId = searchResult.restaurants[0]!.dishes[0]!.dish_id;

  await hostPage.goto('/');
  // Prevent auto-chat from burning model calls; navigate directly to /chat after guest token is created
  await hostPage.route('**/api/chat', (route) =>
    route.fulfill({ status: 200, headers: STREAM_HEADERS, body: sseBody([{ type: 'start', messageId: 'm-g' }, { type: 'finish' }]) }),
  );
  await hostPage.getByRole('button', { name: 'Try as guest' }).click();
  await hostPage.waitForURL('**/chat');

  await hostPage.getByRole('button', { name: 'Manual search' }).click();
  await hostPage.getByRole('button', { name: 'Find dishes' }).click();
  await hostPage.getByRole('button', { name: /Full menu/i }).first().click();
  await hostPage.getByRole('button', { name: 'Add to cart' }).first().click();

  const startGroupBtn = hostPage.getByRole('button', { name: 'Start group order' });
  await expect(startGroupBtn).toBeVisible();
  await startGroupBtn.click();

  const linkInput = hostPage.locator('#desktop-cart-group-link');
  await expect(linkInput).toBeVisible();
  const groupUrl = await linkInput.inputValue();
  expect(groupUrl).toContain('/group#');
  expect(firstRestId).toBeTruthy();
  expect(firstDishId).toBeTruthy();

  // 2. Friend opens the link in a separate unauthenticated browser context at 390x844
  const friendContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const friendPage = await friendContext.newPage();
  await friendPage.goto(groupUrl);

  await expect(friendPage.getByText('The host sees your name, diet, and allergens.')).toBeVisible();
  await friendPage.getByLabel('Your name').fill('Ananya-Subramanian-VeryLongGuestName');
  await friendPage.getByLabel('jain').check();
  await friendPage.getByLabel('peanut').check();
  await friendPage.getByLabel(/Other allergies/i).fill('sesame');
  await friendPage.getByRole('button', { name: 'Join group order' }).click();

  await expect(friendPage.getByTestId('friend-rules-line')).toContainText('jain');
  await expect(friendPage.getByTestId('friend-rules-line')).toContainText('no peanut');
  await expect(friendPage.getByTestId('friend-rules-line')).toContainText('not labelled: sesame');

  // Add an allowed dish from the friend menu
  const addBtn = friendPage.getByRole('button', { name: 'Add to cart' }).first();
  await expect(addBtn).toBeVisible();
  await addBtn.click();

  const whoSection = friendPage.getByRole('region', { name: 'Who ordered what' });
  await expect(whoSection.getByText('Host', { exact: true })).toBeVisible();
  await expect(whoSection.getByText(/Ananya-Subramanian-VeryLongGuestName \(You\)/)).toBeVisible();

  // Zero horizontal overflow at 390px on /group
  const overflow390 = await friendPage.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(overflow390).toBe(false);

  // Also check /group at 1440x900
  await friendPage.setViewportSize({ width: 1440, height: 900 });
  const overflow1440 = await friendPage.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(overflow1440).toBe(false);

  // Host reloads or polls and sees friend in group cart
  await hostPage.reload();
  await expect(hostPage.getByRole('complementary', { name: 'Live cart' }).getByText('Ananya-Subramanian-VeryLongGuestName')).toBeVisible();

  // Keyboard navigation (also verifies sessionStorage reload persistence) and Hallmark Floor check on /group
  await friendPage.reload();
  await expect(friendPage.getByRole('button', { name: 'Leave group' })).toBeVisible();
  await friendPage.keyboard.press('Tab');
  await expect(friendPage.getByRole('link', { name: 'Skip to content' })).toBeFocused();
  await friendPage.keyboard.press('Tab');
  await expect(friendPage.getByRole('link', { name: 'Twiggy Genie home' })).toBeFocused();
  const groupHallmarkIssues = await friendPage.evaluate(() => {
    const out: string[] = [];
    const text = document.body.innerText;
    if (/\u2014|\u2013/.test(text)) out.push('Contains em/en dash');
    if (/\u00B7/.test(text)) out.push('Contains middle dot');
    for (const el of document.querySelectorAll('a, button, label, span, th, p')) {
      const style = getComputedStyle(el);
      const size = parseFloat(style.fontSize);
      if (size <= 15 && style.textTransform === 'uppercase' && el.textContent?.trim()) {
        out.push(`Uppercase small text <=15px: "${el.textContent.trim()}"`);
      }
      if (style.color === 'rgb(0, 0, 0)' || style.backgroundColor === 'rgb(0, 0, 0)' || style.backgroundColor === 'rgb(255, 255, 255)') {
        out.push(`Pure black/white literal on ${el.tagName}`);
      }
    }
    return out;
  });
  expect(groupHallmarkIssues).toEqual([]);

  await friendContext.close();
  await hostContext.close();
});
