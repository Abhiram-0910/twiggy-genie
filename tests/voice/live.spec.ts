import { expect, type Page, test } from '@playwright/test';
import { liveWorld } from './live';
import { bill, DISH } from './helper';

test.use({ viewport: { width: 1366, height: 768 } });
const line = (page: Page) => page.locator('.voice-line b');
const mic = (page: Page) => page.getByRole('button', { name: 'Turn the microphone off' });

async function begin(page: Page) {
  await page.goto('/order');
  await page.getByRole('button', { name: /^Bengaluru / }).click();
  await expect(page.getByLabel('Language of your voice')).toHaveCount(0); // the live voice finds the language itself
  await page.getByRole('button', { name: 'Speak' }).click();
  await expect(line(page)).toHaveText('Listening');
}

test('a whole order by voice: he corrects himself, hears the bill, says yes', async ({ page }) => {
  const live = await liveWorld(page, [bill(), [[['update_cart_item', { dish_id: DISH, quantity: 3 }]], [['preview_order']], 'Three it is.']]);
  await begin(page);
  await expect.poll(live.sound).toBeGreaterThan(3);
  live.tell({ serverContent: { inputTranscription: { text: 'Okay now I am in mood' } } });
  await expect(page.locator('.voice-line')).toContainText('“Okay now I am in mood”');
  live.hears({ understood: 'I’m in the mood for kadai paneer.', heard: ' for a dosa, no no, I want kadai paneer' });
  await expect(page.locator('.talk .me')).toHaveText('I’m in the mood for kadai paneer.');
  await expect(page.getByRole('button', { name: 'Yes, order for ₹272' })).toBeEnabled();
  expect(live.sent[0]).toMatchObject({ message: 'I’m in the mood for kadai paneer.', heard: 'Okay now I am in mood for a dosa, no no, I want kadai paneer', live: true, spoken: true, language: 'English' });
  await page.getByText('What I heard').click();
  await expect(page.locator('.heard p')).toHaveText('Okay now I am in mood for a dosa, no no, I want kadai paneer');
  await expect.poll(() => live.reads).toEqual([{ ok: true, read: true }]);
  expect(live.said[0]).toContain('The total is ₹272. Shall I place the order?');

  live.hears({ understood: 'Make it three.', heard: 'make it two, no, three' });
  await expect(page.getByRole('button', { name: 'Yes, order for ₹816' })).toBeEnabled();
  await expect.poll(() => live.reads.length).toBe(2);
  expect(await live.orders()).toEqual([]);

  live.hears({ understood: 'Yes, place the order.' });
  await expect(page.locator('.word')).toHaveAttribute('aria-label', 'Placed');
  await expect.poll(() => live.said.at(-1)).toContain('Your order is placed');
  expect(await live.orders()).toMatchObject([{ total: 816, items: [{ dish_id: DISH, quantity: 3 }] }]);
  await mic(page).click();
  await expect(page.getByText('The microphone is off.')).toBeVisible();
  await expect.poll(live.closed).toBe(1);
});

test('he interrupts the bill: the voice stops at once, and his yes brings the question once more', async ({ page }) => {
  const live = await liveWorld(page, [bill()]);
  await begin(page);
  live.voice.holds = true;
  live.hears({ understood: 'Kadai paneer.' });
  await expect(line(page)).toHaveText('Speaking');
  live.tell({ serverContent: { interrupted: true } });
  await expect(line(page)).toHaveText('Listening');
  live.voice.holds = false;
  live.hears({ understood: 'Yes.' });
  await expect.poll(() => live.said.at(-1)).toMatch(/^Let me ask once more/);
  expect(await live.orders()).toEqual([]);
  expect(live.sent).toHaveLength(2);
  await expect.poll(() => live.reads).toEqual([{ ok: true, read: true }]);
  live.hears({ understood: 'Yes.', heard: 'haan' });
  await expect(page.locator('.word')).toHaveAttribute('aria-label', 'Placed');
});

test('D326: "place the order" while Genie still reads the bill: it is ordered, without a tap and once', async ({ page }) => {
  const live = await liveWorld(page, [bill(), ['What would you like?']]);
  await begin(page);
  live.voice.holds = true;
  live.hears({ understood: 'Kadai paneer.' });
  await expect(line(page)).toHaveText('Speaking');
  live.tell({ serverContent: { interrupted: true } });
  live.voice.holds = false;
  live.hears({ understood: 'Place the order.', heard: 'order kar do' });
  await expect(page.locator('.word')).toHaveAttribute('aria-label', 'Placed');
  await expect.poll(() => live.said.at(-1)).toContain('Your order is placed');
  live.hears({ understood: 'Place the order.', heard: 'order kar do' });
  await expect.poll(() => live.sent.length).toBe(3);
  await expect.poll(() => live.said.length).toBe(3);
  expect(await live.orders()).toHaveLength(1);
});

test('D326: above the budget the second question is read aloud, a bare yes repeats it, the phrase orders', async ({ page }) => {
  const live = await liveWorld(page, [bill()], { budget: 200 });
  await begin(page);
  live.hears({ understood: 'Kadai paneer.' });
  await expect.poll(() => live.reads.length).toBe(1);
  live.hears({ understood: 'Place the order.' });
  await expect.poll(() => live.said.at(-1)).toMatch(/Order it anyway\?.*“place the order”/);
  await expect(page.locator('.it')).toContainText('“place the order”');
  live.hears({ understood: 'Yes.' });
  await expect.poll(() => live.said.length).toBe(3);
  expect(live.said.at(-1)).toMatch(/Order it anyway\?.*“place the order”/);
  expect(await live.orders()).toEqual([]);
  live.hears({ understood: 'Place the order.' });
  await expect(page.locator('.word')).toHaveAttribute('aria-label', 'Placed');
  expect(await live.orders()).toHaveLength(1);
});

test('the voice says another number than the bill: nothing is ordered on a yes', async ({ page }) => {
  const live = await liveWorld(page, [bill()]);
  live.voice.says = (text) => text.replace('₹272', '₹372');
  await begin(page);
  live.hears({ understood: 'Kadai paneer.' });
  await expect.poll(() => live.reads).toEqual([{ ok: true, read: false }]);
  // D292: no second reading, he says at once that he read it wrong. A second yes orders nothing either.
  live.hears({ understood: 'Yes.' });
  await expect(page.locator('.it')).toContainText('I did not read the bill to you correctly');
  await expect(page.locator('.it')).toContainText('tap the yes button');
  await expect.poll(() => live.said.at(-1)).toContain('I did not read the bill to you correctly');
  live.hears({ understood: 'Yes.' });
  await expect.poll(() => live.sent.length).toBe(3);
  await expect.poll(() => live.said.length).toBe(3);
  expect(live.reads).toHaveLength(1);
  expect(await live.orders()).toEqual([]);
  await expect(page.getByRole('button', { name: 'Yes, order for ₹272' })).toBeEnabled();
});

test('a yes that he takes back at once is never sent, and neither is one after he has turned the microphone off', async ({ page }) => {
  const live = await liveWorld(page, [bill()]);
  await begin(page);
  live.hears({ understood: 'Kadai paneer.' });
  await expect.poll(() => live.reads).toEqual([{ ok: true, read: true }]);
  live.tell({ toolCallCancellation: { ids: [live.hears({ understood: 'Yes.', heard: 'yes no wait' })] } });
  await page.waitForTimeout(1_500);
  expect(live.sent).toHaveLength(1);
  live.hears({ understood: 'Yes.' });
  await mic(page).click();
  await page.waitForTimeout(1_500);
  expect(live.sent).toHaveLength(1);
  expect(await live.orders()).toEqual([]);
});

test('the transcript goes along whole: late pieces, and nothing of the small talk before', async ({ page }) => {
  const live = await liveWorld(page, [['Here you are.']]);
  await begin(page);
  live.chats('she does not eat egg, what is the weather like');
  live.hears({ understood: 'Something spicy.', heard: 'something spicy' });
  await page.waitForTimeout(100);
  live.tell({ serverContent: { inputTranscription: { text: ' no peanuts' } } });
  await expect.poll(() => live.sent.length).toBe(1);
  expect(live.sent[0]).toMatchObject({ heard: 'something spicy no peanuts' });
  await expect.poll(() => live.said.at(-1)).toMatch(/peanut/i);
});

test('he taps yes before the voice has begun to read the bill: it stays silent', async ({ page }) => {
  const live = await liveWorld(page, [bill()]);
  await begin(page);
  live.voice.late = true;
  live.hears({ understood: 'Kadai paneer.' });
  await page.getByRole('button', { name: 'Yes, order for ₹272' }).click();
  await expect(page.locator('.word')).toHaveAttribute('aria-label', 'Placed');
  live.speakNow();
  await page.waitForTimeout(600);
  expect(live.reads).toEqual([]);
  await expect(line(page)).toHaveText('Listening');
});

test('opens a page and goes on there; a new wish leads back to the bill; "stop" turns the microphone off and keeps the cart', async ({ page }) => {
  const live = await liveWorld(page, [bill()]);
  await begin(page);
  live.call('open_page', { page: 'orders' });
  await expect(page).toHaveURL(/\/orders$/);
  await expect(page.getByRole('complementary', { name: 'Voice' })).toContainText('Listening');
  live.call('open_page', { page: 'https://example.com' });
  live.hears({ understood: 'Kadai paneer.' });
  await expect(page).toHaveURL(/\/order$/);
  await expect(page.getByRole('button', { name: 'Yes, order for ₹272' })).toBeEnabled();
  await expect.poll(() => live.reads.length).toBe(1);
  live.call('stop_listening', {});
  await expect(page.getByText('The microphone is off.')).toBeVisible();
  await expect.poll(live.closed).toBe(1);
  await expect(page.getByRole('button', { name: 'Yes, order for ₹272' })).toBeEnabled();
});

for (const [language, wish, change, order, says] of [
  ['English', 'kadai paneer please', 'no, make it three', 'place the order', 'Your order is placed'],
  ['Hinglish', 'mujhe kadai paneer chahiye', 'nahi, teen kar do', 'order kar do', 'Aapka order ho gaya'],
  ['Hindi', 'मुझे कड़ाही पनीर चाहिए', 'नहीं, तीन कर दो', 'ऑर्डर कर दो', 'आपका ऑर्डर हो गया'],
  ['Telugu', 'నాకు కడాయి పనీర్ కావాలి', 'కాదు, మూడు చేయండి', 'ఆర్డర్ చేయండి', 'మీ ఆర్డర్ అయింది'],
] as const) {
  test(`a whole order by voice in ${language}: wish, change, bill, the words that order`, async ({ page }) => {
    const live = await liveWorld(page, [bill(), [[['update_cart_item', { dish_id: DISH, quantity: 3 }]], [['preview_order']], 'OK.']]);
    await begin(page);
    live.hears({ understood: 'I want kadai paneer.', heard: wish, language });
    await expect(page.locator('.sheet').getByRole('button', { name: /272/ })).toBeEnabled();
    live.hears({ understood: 'No, make it three.', heard: change, language });
    await expect(page.locator('.sheet').getByRole('button', { name: /816/ })).toBeEnabled();
    expect(await live.orders()).toEqual([]);
    await expect.poll(() => live.said.at(-1)).toContain('816');
    live.hears({ understood: 'Place the order.', heard: order, language });
    await expect(page.locator('.word')).toBeVisible();
    await expect.poll(() => live.said.at(-1)).toContain(says);
    expect(live.sent.at(-1)).toMatchObject({ heard: order, language });
    expect(await live.orders()).toMatchObject([{ total: 816, items: [{ dish_id: DISH, quantity: 3 }] }]);
  });
}

test('the old bill still sounds when the new one is there: its reading is not taken for the new bill, and the words order', async ({ page }) => {
  const live = await liveWorld(page, [bill(), [[['update_cart_item', { dish_id: DISH, quantity: 3 }]], [['preview_order']], 'Three it is.']]);
  await begin(page);
  live.voice.long = true; // 4 seconds of sound, and Google is done with it at once
  live.hears({ understood: 'Kadai paneer.' });
  await expect(line(page)).toHaveText('Speaking');
  live.voice.long = false;
  live.hears({ understood: 'Make it three.' });
  await expect(page.getByRole('button', { name: 'Yes, order for ₹816' })).toBeEnabled();
  await expect.poll(() => live.said.at(-1)).toContain('816');
  await expect(line(page)).toHaveText('Listening', { timeout: 10_000 });
  await expect.poll(() => live.reads).toEqual([{ ok: true, read: true }]);
  live.hears({ understood: 'Place the order.' });
  await expect(page.locator('.word')).toBeVisible();
  expect(await live.orders()).toMatchObject([{ total: 816 }]);
});

test('D327: he changes the profile by voice; the bill ends, and the profile page shows the new value at once', async ({ page }) => {
  const live = await liveWorld(page, [bill()], { budget: 900 });
  await begin(page);
  live.hears({ understood: 'Kadai paneer.' });
  await expect(page.getByRole('button', { name: 'Yes, order for ₹272' })).toBeEnabled();
  await expect.poll(() => live.reads.length).toBe(1);
  live.hears({ understood: 'Set my budget to 700.' });
  await expect(page.locator('.it')).toContainText('Budget: ₹700 instead of ₹900');
  await expect(page.locator('.it')).toContainText('The bill from before no longer counts');
  await expect(page.getByRole('button', { name: 'Yes, order for ₹272' })).toHaveCount(0);
  live.call('open_page', { page: 'profile' });
  await expect(page.locator('#budget')).toHaveValue('700');
  live.hears({ understood: 'Raise my budget to 800.' });
  await expect.poll(() => live.said.at(-1)).toContain('₹800 instead of ₹700');
  live.call('open_page', { page: 'profile' });
  await expect(page.locator('#budget')).toHaveValue('700');
  live.hears({ understood: 'Yes.', heard: 'yes' });
  await expect.poll(() => live.said.at(-1)).toContain('Saved in your profile. Budget: ₹800');
  live.call('open_page', { page: 'profile' });
  await expect(page.locator('#budget')).toHaveValue('800');
  expect(await live.orders()).toEqual([]);
});

test('a minute of silence, a hidden tab and a broken line each end it with a word, never with a dead button', async ({ page }) => {
  await page.clock.install();
  const live = await liveWorld(page, []);
  await begin(page);
  await page.clock.fastForward(61_000);
  await expect(page.getByText('I heard nothing for a minute')).toBeVisible();
  await page.getByRole('button', { name: 'Speak' }).click();
  await expect(line(page)).toHaveText('Listening');
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(page.getByText('You left the page')).toBeVisible();
  await expect.poll(live.closed).toBe(2);
  await page.evaluate(() => Object.defineProperty(document, 'hidden', { value: false, configurable: true }));
  await page.getByRole('button', { name: 'Speak' }).click();
  await expect(line(page)).toHaveText('Listening');
  // An answer that never came may not hold the microphone open.
  await page.route('**/api/chat', (route) => route.abort());
  live.hears({ understood: ' Kadai paneer. ' });
  await expect.poll(() => live.said.at(-1)).toContain('could not get an answer');
  await expect(line(page)).toHaveText('Listening');
  await live.drop();
  await expect(page.getByText('The live voice broke off')).toBeVisible();
  await page.getByRole('button', { name: 'Speak' }).click();
  await expect(line(page)).toHaveText('Listening');
});

test('before the first use a note says where the sound goes, and nothing starts without a yes to it', async ({ page }) => {
  const live = await liveWorld(page, []);
  await page.addInitScript(() => { if (!sessionStorage.getItem('seen')) { sessionStorage.setItem('seen', '1'); localStorage.removeItem('twiggy_voice_agreed'); } });
  await page.goto('/order');
  await page.getByRole('button', { name: /^Bengaluru / }).click();
  await expect(page.getByLabel('Language of your voice')).toHaveCount(0);
  await page.getByRole('button', { name: 'Speak' }).click();
  await expect(page.getByText('the sound goes to Google')).toBeVisible();
  await expect(page.getByText('people there may read it')).toBeVisible();
  expect(live.sound()).toBe(0);
  await page.getByRole('button', { name: 'Not now' }).click();
  await expect(page.getByText('the sound goes to Google')).toHaveCount(0);
  await page.getByRole('button', { name: 'Speak' }).click();
  await page.getByRole('button', { name: 'Start talking' }).click();
  await expect(line(page)).toHaveText('Listening');
});

test('he presses before his guest account is there and before the server has answered: it is the live voice all the same', async ({ page }) => {
  await liveWorld(page, []);
  await browserMic(page);
  await page.route('**/api/voice/session', async (route) => {
    if (route.request().method() === 'GET') await new Promise((resolve) => setTimeout(resolve, 800));
    return route.fallback();
  });
  await page.route('**/api/eval/token', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 3_500));
    return route.fallback();
  });
  await page.goto('/order');
  await page.getByRole('button', { name: /^Bengaluru / }).click();
  await page.getByRole('button', { name: 'Speak' }).click();
  await expect(line(page)).toHaveText('Listening', { timeout: 12_000 });
});

/** The microphone of the browser itself: it hears what the test says. */
const browserMic = (page: Page) => page.addInitScript(() => {
  class Mic {
    onresult?: (event: object) => void; onend?: () => void;
    start() { Object.assign(window, { hear: (transcript: string) => { this.onresult?.({ results: [[{ transcript }]] }); this.onend?.(); } }); }
    stop() {} abort() {}
  }
  Object.assign(window, { SpeechRecognition: Mic, webkitSpeechRecognition: Mic });
  Object.assign(AbortSignal, { any: undefined }); // as in Safari before 17.4
});
const hear = (page: Page, text: string) => page.evaluate((words) => (window as unknown as { hear: (text: string) => void }).hear(words), text);

test('without the live voice: the microphone of the browser, one cleaned sentence, and both texts go to Genie', async ({ page }) => {
  const live = await liveWorld(page, [['Here you are.']]);
  await browserMic(page);
  await page.unroute('**/api/voice/session');
  await page.route('**/api/voice/session', (route) => (route.request().method() === 'GET' ? route.fulfill({ json: { ok: true, live: true } }) : route.fulfill({ status: 429, json: { ok: false, refusal: { code: 'RATE_LIMITED', message: 'Too many.' } } })));
  await page.route('**/api/voice/clean', (route) => route.fulfill({ json: { ok: true, understood: 'No peanut, onion is fine.' } }));
  await page.goto('/order');
  await page.getByRole('button', { name: /^Bengaluru / }).click();
  await expect(page.getByLabel('Language of your voice')).toHaveCount(0);
  await page.getByRole('button', { name: 'Speak' }).click();
  await expect(page.getByText('I write down what you say')).toBeVisible();
  await hear(page, 'no onion actually onion is fine but no peanut');
  await expect(page.locator('textarea')).toHaveValue('No peanut, onion is fine.');
  expect(live.sent).toHaveLength(0);
  await page.locator('.say form button[type=submit]').click();
  await expect(page.locator('.it')).toHaveText('Here you are.');
  expect(live.sent[0]).toMatchObject({ message: 'No peanut, onion is fine.', heard: 'no onion actually onion is fine but no peanut', spoken: true });
  expect(live.sent[0]).not.toHaveProperty('live');
  await expect(page.getByText('What I heard')).toBeVisible();
});

test('D326: the microphone of the browser: a bare yes is told the words, and the phrase orders without a tap', async ({ page }) => {
  const live = await liveWorld(page, [bill()]);
  await browserMic(page);
  await page.unroute('**/api/voice/session');
  await page.route('**/api/voice/session', (route) => route.fulfill({ json: { ok: true, live: false } }));
  await page.route('**/api/voice/clean', (route) => route.abort());
  await page.goto('/order');
  await page.getByRole('button', { name: /^Bengaluru / }).click();
  const says = async (words: string) => {
    await page.getByRole('button', { name: 'Speak' }).click();
    await hear(page, words);
    await expect(page.locator('textarea')).toHaveValue(words);
    await page.locator('.say form button[type=submit]').click();
  };
  await says('kadai paneer');
  await expect(page.getByRole('button', { name: 'Yes, order for ₹272' })).toBeEnabled();
  await says('haan');
  await expect(page.locator('.it')).toContainText('“');
  expect(await live.orders()).toEqual([]);
  await expect(page.getByRole('button', { name: 'Yes, order for ₹272' })).toBeEnabled();
  await says('place the order');
  await expect(page.locator('.word')).toHaveAttribute('aria-label', 'Placed');
  expect(live.sent.at(-1)).toMatchObject({ message: 'place the order', spoken: true });
  expect(await live.orders()).toHaveLength(1);
});

test('without the cleaning step too: the words stand in the field, and he sends them', async ({ page }) => {
  const live = await liveWorld(page, [['Here you are.']]);
  await browserMic(page);
  await page.unroute('**/api/voice/session');
  await page.route('**/api/voice/session', (route) => route.fulfill({ json: { ok: true, live: false } }));
  await page.route('**/api/voice/clean', (route) => route.abort());
  await page.goto('/order');
  await page.getByRole('button', { name: /^Bengaluru / }).click();
  await page.getByRole('button', { name: 'Speak' }).click();
  await hear(page, 'a dosa no peanuts');
  await expect(page.locator('textarea')).toHaveValue('a dosa no peanuts');
  await page.locator('.say form button[type=submit]').click();
  await expect(page.locator('.it')).toHaveText('Here you are.');
  expect(live.sent[0]).toMatchObject({ message: 'a dosa no peanuts', spoken: true });
  expect(live.sent[0]).not.toHaveProperty('heard');
});

test('the page shows his words in his own script, and the server gets the English ones. With a choice Genie answers in it', async ({ page }) => {
  const live = await liveWorld(page, [bill()]);
  await begin(page);
  live.hears({ understood: 'I want kadai paneer, no peanuts.', shown: 'నాకు కడాయి పనీర్ కావాలి, పల్లీలు వద్దు.', heard: 'naku dosa kaadu kadai paneer kavali palli vaddu', language: 'Telugu' });
  await expect(page.locator('.talk .me')).toHaveText('నాకు కడాయి పనీర్ కావాలి, పల్లీలు వద్దు.');
  expect(live.sent[0]).toMatchObject({ message: 'I want kadai paneer, no peanuts.', language: 'Telugu' });
  expect(JSON.stringify(live.sent[0])).not.toContain('కడాయి');
  await expect(page.getByRole('button', { name: 'Yes, order for ₹272' })).toBeEnabled();
  // Another number in the line for the eyes: what was heard stands there instead.
  live.hears({ understood: 'Make it two.', shown: '3 కావాలి.', heard: 'rendu kavali', language: 'Telugu' });
  await expect(page.locator('.talk .me')).toHaveText('rendu kavali');
});

test('the model asks again by itself before it has read the answer: the message goes out once', async ({ page }) => {
  const live = await liveWorld(page, [bill(), bill()]);
  live.voice.late = true;
  await begin(page);
  live.hears({ understood: 'Kadai paneer.' });
  await expect.poll(() => live.sent.length).toBe(1);
  await page.waitForTimeout(500);
  // Nobody has spoken since then.
  live.hears({ understood: 'Kadai paneer.', heard: '' });
  await page.waitForTimeout(1_500);
  expect(live.sent).toHaveLength(1);
  // The answer was read to its end. The same words are a new message now, also when their transcript never comes.
  live.speakNow();
  await expect.poll(() => live.said.length).toBe(1);
  await page.waitForTimeout(600);
  live.hears({ understood: 'Kadai paneer.', heard: '' });
  await expect.poll(() => live.sent.length).toBe(2);
});

test('a call that is taken back while it waits, and comes again: the message is sent and answered', async ({ page }) => {
  const live = await liveWorld(page, [bill(), bill()]);
  await begin(page);
  let free = () => {};
  const held = new Promise<void>((resolve) => { free = resolve; });
  await page.route('**/api/chat', async (route) => { await held; return route.fallback(); });
  live.hears({ understood: 'Kadai paneer.' });
  await page.waitForTimeout(700);
  const second = live.hears({ understood: 'Make it two.' });
  await page.waitForTimeout(700);
  live.tell({ toolCallCancellation: { ids: [second] } });
  live.hears({ understood: 'Make it two.', heard: '' });
  await page.waitForTimeout(1_300);
  free();
  await expect.poll(() => live.sent.length).toBe(2);
  await expect.poll(() => live.said.length).toBeGreaterThan(1);
});

test('an answer from before ends while the next message is under way: that message still goes out once', async ({ page }) => {
  const live = await liveWorld(page, [bill(), bill(), bill()]);
  live.voice.long = true;
  await begin(page);
  live.hears({ understood: 'Kadai paneer.' });
  await expect.poll(() => live.said.length).toBe(1);
  let free = () => {};
  const held = new Promise<void>((resolve) => { free = resolve; });
  await page.route('**/api/chat', async (route) => { await held; return route.fallback(); });
  live.hears({ understood: 'Add one more.' });
  await page.waitForTimeout(5_000); // the sound of the first answer is over
  live.hears({ understood: 'Add one more.', heard: '' });
  await page.waitForTimeout(1_500);
  free();
  await page.waitForTimeout(2_000);
  expect(live.sent).toHaveLength(2);
});
