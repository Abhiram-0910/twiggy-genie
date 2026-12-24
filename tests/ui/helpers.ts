import fs from 'node:fs';
import type { Page } from '@playwright/test';
import { findCachedChromium } from './fixtures';

export const setup = { launchOptions: { executablePath: findCachedChromium() }, timezoneId: 'Asia/Kolkata' };

type Recording = Record<'cart' | 'profile' | 'suggestions' | 'group' | 'patch' | 'preview' | 'order', object> & { chat: string[] };
/** Answers of our own server, recorded, so that a test of the page needs no model. */
export const recorded = JSON.parse(fs.readFileSync('tests/ui/recording.json', 'utf8')) as Recording;
export const MESSAGES = [
  "order something spicy under ₹300 that arrives in 30 minutes, no peanuts, I'm vegetarian", 'make it two', 'swap it for something else under 200',
];

/** Bills run out after ten minutes, so a recorded one gets a new end. Nothing else is changed. */
const alive = (body: string) => body.replace(/"expires_at":"[^"]+"/g, `"expires_at":"${new Date(Date.now() + 600_000).toISOString()}"`);
type Part = { type: string; data?: object; delta?: string; id?: string };
export const stream = (...parts: Part[]) => (
  [{ type: 'start', messageId: crypto.randomUUID() }, ...parts, { type: 'finish' }].map((part) => `data: ${JSON.stringify(part)}\n\n`).join('') + 'data: [DONE]\n\n'
);

/** `over` gives other answers for single addresses: a body, or null for a lost connection. */
export async function replay(page: Page, over: Record<string, object | string | null> = {}) {
  let message = 0;
  await page.addInitScript(() => localStorage.setItem('twiggy_guest_token', 'recorded'));
  await page.route('**/api/**', (route) => {
    const { pathname } = new URL(route.request().url());
    const json = (data: object) => route.fulfill({ json: JSON.parse(alive(JSON.stringify(data))) as object });
    const chat = (body: string) => route.fulfill({ headers: { 'content-type': 'text/event-stream; charset=utf-8', 'x-vercel-ai-ui-message-stream': 'v1' }, body: alive(body) });
    const other = over[`${route.request().method()} ${pathname}`] ?? over[pathname];
    if (other === null || over[`${route.request().method()} ${pathname}`] === null) return route.abort();
    if (typeof other === 'string') return chat(other);
    if (other) return json(other);
    if (pathname === '/api/auth/get-session') return route.fulfill({ json: null });
    if (pathname === '/api/choices') return route.continue();
    if (pathname === '/api/chat') return chat(recorded.chat[message++]!);
    if (pathname === '/api/chips') return json({ ok: true, chips: [], fitting: 450, dishes: 500 });
    if (pathname === '/api/orders/preview') return json(recorded.preview);
    if (pathname.endsWith('/stream')) {
      const next = { ...recorded.order, status: 'PREPARING', next_status: 'OUT_FOR_DELIVERY', seconds_to_next: 60, can_cancel: false };
      return route.fulfill({ headers: { 'content-type': 'text/event-stream' }, body: `data: ${JSON.stringify(next)}\n\n` });
    }
    if (pathname.endsWith('/bill')) return json({ ok: true, people: [] });
    if (pathname === '/api/orders') return json(route.request().method() === 'POST' ? recorded.order : { ok: true, orders: [] });
    if (pathname === '/api/cart') return json(route.request().method() === 'PATCH' ? recorded.patch : recorded.cart);
    if (pathname === '/api/profile') return json(recorded.profile);
    if (pathname === '/api/suggestions') return json(recorded.suggestions);
    if (pathname === '/api/group') return json(recorded.group);
    return route.abort();
  });
}

/** SHOTS=<folder> saves a picture at the three sizes that the owner looks at. */
export async function shoot(page: Page, name: string) {
  if (!process.env.SHOTS) return;
  const before = page.viewportSize()!;
  for (const [width, height] of [[1536, 775], [390, 844], [844, 390]] as const) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(700);
    await page.screenshot({ path: `${process.env.SHOTS}/${name}-${width}x${height}.png` });
  }
  await page.setViewportSize(before);
}

/** What no page may have: scrolling sideways, cut text, text under 14 px, controls under 48 px. */
export const faults = (page: Page) => page.evaluate(() => {
  const found: string[] = [];
  const [wide, high] = [window.innerWidth, window.innerHeight];
  const { scrollWidth, scrollHeight } = document.documentElement;
  if (scrollWidth > wide) found.push(`the page is ${scrollWidth} wide`);
  if (scrollHeight > high) found.push(`the page is ${scrollHeight} high`);
  for (const el of document.querySelectorAll<HTMLElement>('.app *')) {
    const { left, right, width, height } = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    if (width <= 1 || height === 0 || style.visibility === 'hidden' || el.closest('.vh, .skip, .roll, svg')) continue;
    const own = [...el.childNodes].some((node) => node.nodeType === 3 && node.textContent!.trim());
    const name = `${el.tagName.toLowerCase()}.${el.className} "${el.textContent!.trim().slice(0, 40)}"`;
    if (own && parseFloat(style.fontSize) < 13.99) found.push(`${name} has ${style.fontSize}`);
    // A row that scrolls sideways by design may go past its edge. Everything else may not.
    const row = el.closest('.chips:not(.wrap), .fan');
    if (own && !row && (left < -1 || right > wide + 1)) found.push(`${name} leaves the page`);
    if (own && !row && el.scrollWidth > el.clientWidth + 1 && style.display !== 'inline' && style.textOverflow !== 'ellipsis' && !el.matches('option, select, textarea')) found.push(`${name} is wider than its box`);
    if (el.matches('input, select, textarea') && parseFloat(style.fontSize) < 16) found.push(`${name} has ${style.fontSize}, so an iPhone zooms in`);
    if (el.matches('button, input, select, a.btn, .nav a, summary') && height < 47.5) found.push(`${name} is ${Math.round(height)} high`);
  }
  return [...new Set(found)];
});

/** Completely inside the window, and nothing lies on top of it. */
export const inView = (page: Page, selector: string) => page.evaluate((wanted) => {
  const all = [...document.querySelectorAll(wanted)];
  if (!all.length) return [`${wanted} is missing`];
  return all.flatMap((el) => {
    const { left, top, right, bottom, width, height } = el.getBoundingClientRect();
    const name = `${wanted} "${el.textContent!.trim().slice(0, 24)}" at ${Math.round(top)}-${Math.round(bottom)}`;
    if (top < 0 || left < 0 || right > window.innerWidth + 1 || bottom > window.innerHeight + 1) return [`${name} is outside`];
    return [[.5, .5], [.5, .1], [.5, .9]].flatMap(([x, y]) => {
      const hit = document.elementFromPoint(left + width * x!, top + height * y!);
      return el.contains(hit) || hit?.contains(el) && !hit.matches('.foot, .note') ? [] : [`${name} is covered by ${hit?.className || hit?.tagName}`];
    });
  });
}, selector);
