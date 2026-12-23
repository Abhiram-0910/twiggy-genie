import { type APIRequestContext, expect, test } from '@playwright/test';
import { findCachedChromium } from './fixtures';

// Faults found in the review of the extras. The group runs on the real server; only faults and the answers of the model are made here.
const executablePath = findCachedChromium();
if (executablePath) test.use({ launchOptions: { executablePath } });

async function newGroup(request: APIRequestContext) {
  const guest = await (await request.post('/api/eval/token', { data: { city: 'Bengaluru', diet: 'nonveg', allergens: [], budget: 500 } })).json();
  const headers = { authorization: `Bearer ${guest.token}` };
  await request.post('/api/cart', { headers, data: { dish_id: 'D0618', quantity: 1 } });
  const { link_token } = await (await request.post('/api/group', { headers })).json();
  return { token: guest.token as string, headers, url: `/group#${link_token}` };
}

test('a friend survives a lost connection and a failed leave, and is asked before a second group takes over', async ({ page, request }) => {
  const [first, second] = [await newGroup(request), await newGroup(request)];
  await page.goto(first.url);
  await page.getByLabel('Your name').fill('Ravi');
  await page.getByRole('button', { name: 'Join group order' }).click();
  const leave = page.getByRole('button', { name: 'Leave group' });
  await expect(leave).toBeVisible();

  const down = (route: { fulfill: (answer: object) => Promise<void> }) => route.fulfill({
    status: 503, contentType: 'application/json', body: JSON.stringify({ ok: false, refusal: { code: 'TEMPORARY_ERROR', message: 'Please try again.' } }),
  });
  await page.route('**/api/group/friend', down);
  await page.waitForResponse((answer) => answer.url().endsWith('/api/group/friend') && answer.status() === 503);
  await leave.click();
  await expect(page.getByText('Please try again.')).toBeVisible();
  await expect(leave).toBeVisible();
  await page.unroute('**/api/group/friend');

  // The menu fails once after a reload and comes with the next round.
  let menus = 0;
  await page.route('**/api/group/friend/menu', (route) => (menus++ < 1 ? down(route) : route.continue()));
  await page.reload();
  await expect(page.getByRole('button', { name: 'Add to cart' }).first()).toBeVisible({ timeout: 8000 });

  await page.goto(second.url);
  await expect(page.getByText('This is the link of another group.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Join group order' })).toBeVisible();
  await page.getByRole('button', { name: 'Back to the group you are in' }).click();
  await expect(leave).toBeVisible();
  const { group } = await (await request.get('/api/group', { headers: second.headers })).json();
  expect(group.people).toHaveLength(1);
});

test('a bill is withdrawn when a friend leaves the cart, and a replaced link is no longer shown', async ({ page, request }) => {
  const host = await newGroup(request);
  const join = await request.post('/api/group/join', { headers: { authorization: `Bearer ${host.url.split('#')[1]}` }, data: { name: 'Ravi', diet: 'nonveg' } });
  const friend = { authorization: `Bearer ${(await join.json()).friend_key}` };
  await request.put('/api/group/friend/items', { headers: friend, data: { dish_id: 'D0618', quantity: 1 } });
  await page.addInitScript((token) => localStorage.setItem('twiggy_guest_token', token), host.token);
  await page.goto('/chat');
  const cart = page.getByRole('complementary', { name: 'Live cart' });
  await cart.getByRole('button', { name: 'New link' }).click();
  await expect(cart.getByLabel(/Share this link/)).toBeVisible();
  await request.post('/api/group', { headers: host.headers }); // the same host in another tab
  await expect(cart.getByLabel(/Share this link/)).toBeHidden({ timeout: 8000 });

  await cart.getByRole('button', { name: 'Preview order' }).click();
  const yes = page.getByRole('button', { name: /Yes, place order/ });
  await expect(yes).toBeVisible();
  await request.put('/api/group/friend/items', { headers: friend, data: { dish_id: 'D0618', quantity: 0 } });
  await expect(yes).toBeHidden({ timeout: 8000 });
  await expect(page.getByText('The cart has changed since this bill')).toBeVisible();
});

test('a spoken yes to a question is sent, a late result does not fill the box, and sentences stay apart', async ({ page, request }) => {
  const { token } = await newGroup(request);
  await page.addInitScript((guest) => {
    localStorage.setItem('twiggy_guest_token', guest);
    class Mic {
      onresult: ((event: unknown) => void) | null = null;
      start() { (window as unknown as { hear: (text: string) => void }).hear = (text) => this.onresult?.({ results: [[{ transcript: text }]] }); }
      stop() {}
      abort() {}
    }
    (window as unknown as { SpeechRecognition: unknown }).SpeechRecognition = Mic;
  }, token);
  const sent: unknown[] = [];
  await page.route('**/api/chat', (route) => {
    sent.push(route.request().postDataJSON());
    const parts = ['Let me look.', 'Shall I add it?'].flatMap((delta, n) => [
      { type: 'text-start', id: `t${n}` }, { type: 'text-delta', id: `t${n}`, delta }, { type: 'text-end', id: `t${n}` },
    ]);
    const body = [{ type: 'start', messageId: `m${sent.length}` }, ...parts, { type: 'finish' }].map((part) => `data: ${JSON.stringify(part)}\n\n`).join('');
    return route.fulfill({ status: 200, headers: { 'content-type': 'text/event-stream', 'x-vercel-ai-ui-message-stream': 'v1' }, body: `${body}data: [DONE]\n\n` });
  });
  await page.goto('/chat');
  const hear = (text: string) => page.evaluate((heard) => (window as unknown as { hear: (text: string) => void }).hear(heard), text);
  await page.getByRole('button', { name: 'Speak' }).click();
  await hear('yes');
  await page.getByRole('button', { name: 'Send' }).click();
  await hear('yes');
  await expect.poll(() => sent).toHaveLength(1);
  expect(sent[0]).toMatchObject({ message: 'yes', spoken: true });
  await expect(page.locator('#chat-prompt')).toHaveValue('');
  expect(await page.getByTestId('genie-sentence').textContent()).toBe('Let me look.\nShall I add it?');
});
