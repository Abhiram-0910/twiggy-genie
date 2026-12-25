import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET as authGet, POST as authPost } from '@/app/api/auth/[...all]/route';
import { POST as ask } from '@/app/api/auth/request-password-reset/route';
import { db } from '@/db/client';
import { apiToken, sentMail, session, user, verification } from '@/db/schema';
import { RESET_LIMITS } from '@/server/reset';
import { RESET_WORDS } from '@/server/reset-mail';
import { createToken, findToken } from '@/server/tokens';
import { saveLanguage } from '@/server/users';

type Sent = { from: { name: string; address: string }; to: string; subject: string; text: string; html: string };
const box = vi.hoisted(() => ({ mails: [] as Sent[], work: [] as Promise<unknown>[], transport: null as unknown, broken: false }));
vi.mock('nodemailer', () => ({
  createTransport: (options: unknown) => {
    box.transport = options;
    return { sendMail: async (mail: Sent) => { if (box.broken) throw Object.assign(new Error(`535 for ${mail.to}: ${mail.text}`), { code: 'EAUTH' }); box.mails.push(mail); } };
  },
}));
vi.mock('@vercel/functions', () => ({ waitUntil: (work: Promise<unknown>) => { box.work.push(work); } }));

const request = (path: string, method: string, body?: unknown, headers: Record<string, string> = {}) => new Request(`http://localhost/api/auth/${path}`, {
  method, headers: { 'content-type': 'application/json', origin: 'http://localhost', ...headers }, body: body === undefined ? undefined : JSON.stringify(body),
});
const cookieOf = (response: Response) => response.headers.getSetCookie().map((cookie) => cookie.split(';')[0]).join('; ');
const OLD = 'correct horse battery';
let people = 0;
async function join(email = `person${++people}@mail.example.com`) {
  const made = await authPost(request('sign-up/email', 'POST', { name: '<b>Win ₹5000</b>', email, password: OLD }));
  expect(made.status).toBe(200);
  return { email, cookie: cookieOf(made), id: ((await made.json()) as { user: { id: string } }).user.id };
}
/** Asks, waits for the work behind the answer, and gives the answer with the mails that came of it. */
async function asks(email: string, visitor = `10.0.0.${++people}`, more: object = {}) {
  const before = box.mails.length;
  const answer = await ask(request('request-password-reset', 'POST', { email, ...more }, { 'x-forwarded-for': visitor }));
  const early = box.mails.length - before;
  await Promise.all(box.work.splice(0));
  return { status: answer.status, body: await answer.text(), early, mails: box.mails.slice(before) };
}
const tokenIn = (mail: Sent) => /#token=(\w+)$/m.exec(mail.text)![1]!;
const set = (token: string, newPassword = 'a brand new one') => authPost(request('reset-password', 'POST', { token, newPassword }));
const login = async (email: string, password: string) => (await authPost(request('sign-in/email', 'POST', { email, password }))).status;

beforeEach(async () => {
  vi.stubEnv('MAIL_USER', 'genie@fixture.invalid');
  vi.stubEnv('MAIL_APP_PASSWORD', 'not a real one');
  vi.stubEnv('BETTER_AUTH_URL', '');
  box.broken = false;
  await db.delete(sentMail);
});
afterEach(() => { vi.unstubAllEnvs(); vi.useRealTimers(); });

describe('asking for a link', () => {
  it('answers the same for a known, an unknown and a shared address, before it looks anything up', async () => {
    const { email } = await join();
    const shared = await join('veg@demo.twiggy.example');
    const [known, unknown, demo] = [await asks(email.toUpperCase()), await asks('nobody@mail.example.com'), await asks(shared.email)];
    expect([known.mails.length, unknown.mails.length, demo.mails.length]).toEqual([1, 0, 0]);
    expect(known).toMatchObject({ status: 200, body: unknown.body, early: 0 });
    expect(demo).toMatchObject({ status: 200, body: unknown.body, early: 0 });
    expect(await login(shared.email, OLD)).toBe(200);
  });
  it('sends to the stored address, from Twiggy Genie, without the name of the user, and leads only to our own page', async () => {
    const { email } = await join();
    const { mails: [mail] } = await asks(email, undefined, { redirectTo: 'https://evil.example/steal', callbackURL: 'https://evil.example' });
    expect(mail).toMatchObject({ to: email, from: { name: 'Twiggy Genie', address: 'genie@fixture.invalid' } });
    expect(box.transport).toMatchObject({ host: 'smtp.gmail.com', secure: true });
    for (const part of [mail!.subject, mail!.text, mail!.html]) expect(part).not.toMatch(/5000|evil/);
    const links = [...(mail!.text + mail!.html).matchAll(/https?:\/\/[^\s"<]+/g)].map(([link]) => link);
    expect(new Set(links.map((link) => link.split('#')[0]))).toEqual(new Set(['http://localhost:3000/reset']));
  });
  it.each(['en', 'hi', 'te', 'hinglish'] as const)('writes in the language of the user: %s', async (language) => {
    const { email, id } = await join();
    await saveLanguage(id, language);
    const { mails: [mail] } = await asks(email);
    expect(mail!.subject).toBe(RESET_WORDS[language].subject);
    for (const sentence of [RESET_WORDS[language].asked, RESET_WORDS[language].rules, RESET_WORDS[language].not_you]) {
      expect(mail!.text).toContain(sentence);
      expect(mail!.html).toContain(sentence);
    }
  });
  it('stops after 3 mails for an address and 5 for a visitor in an hour, with the same answer', async () => {
    const { email } = await join();
    const sent: number[] = [];
    for (let i = 0; i < 5; i++) sent.push((await asks(email)).mails.length);
    expect(sent).toEqual([1, 1, 1, 0, 0]);
    const others = [];
    for (let i = 0; i < 7; i++) others.push(await asks((await join()).email, '10.9.9.9'));
    expect(others.map(({ mails }) => mails.length)).toEqual([1, 1, 1, 1, 1, 0, 0]);
    expect(new Set(others.map(({ status, body }) => `${status} ${body}`)).size).toBe(1);
    await db.update(sentMail).set({ created_at: new Date(Date.now() - 61 * 60_000) });
    expect((await asks(email)).mails).toHaveLength(1);
  });
  it('stops after 100 mails of the whole site in a day, and of many requests at once not one more gets through', async () => {
    const { email } = await join();
    await db.insert(sentMail).values(Array.from({ length: RESET_LIMITS.site - 1 }, (_, i) => ({ id: `s${i}`, to_hash: `t${i}`, made_from: `m${i}`, created_at: new Date(Date.now() - 23 * 60 * 60_000) })));
    expect((await asks(email)).mails).toHaveLength(1);
    expect((await asks((await join()).email)).mails).toHaveLength(0);
    await db.update(sentMail).set({ created_at: new Date(Date.now() - 25 * 60 * 60_000) });
    const at_once = await join();
    const before = box.mails.length;
    await Promise.all(Array.from({ length: 12 }, () => ask(request('request-password-reset', 'POST', { email: at_once.email }))));
    await Promise.all(box.work.splice(0));
    expect(box.mails.length - before).toBeLessThanOrEqual(RESET_LIMITS.address);
  });
  it('keeps no address and no token in the database, and names neither in a log when the mail fails', async () => {
    const { email } = await join();
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { mails: [mail] } = await asks(email);
    const stored = JSON.stringify([await db.select().from(sentMail), await db.select().from(verification)]);
    expect(stored).not.toContain(email);
    expect(stored).not.toContain(tokenIn(mail!));
    box.broken = true;
    expect((await asks(email)).status).toBe(200);
    const said = log.mock.calls.flat().join('\n');
    expect(said).toMatch(/EAUTH/);
    expect(said).not.toMatch(/token|@/);
    log.mockRestore();
  });
  it('does not exist without the two variables', async () => {
    const { email } = await join();
    const { mails: [mail] } = await asks(email);
    vi.stubEnv('MAIL_APP_PASSWORD', '');
    expect(await asks(email)).toMatchObject({ status: 404, mails: [] });
    expect((await set(tokenIn(mail!))).status).toBe(404);
  });
  it('opens no other route', async () => {
    for (const path of ['change-password', 'forget-password', 'verify-password', 'send-verification-email']) expect((await authPost(request(path, 'POST', { email: 'a@b.co' }))).status, path).toBe(404);
    expect((await authGet(request('reset-password/abc?callbackURL=https://evil.example', 'GET'))).status).toBe(404);
  });
});

describe('the new password', () => {
  it('works once, and ends every session, every key and every other link', async () => {
    const { email, id, cookie } = await join();
    const { token: key } = await createToken(id);
    const [first, second] = [tokenIn((await asks(email)).mails[0]!), tokenIn((await asks(email)).mails[0]!)];
    expect((await set(first, 'short')).status).toBe(400);
    expect(await findToken(key)).toBeDefined();
    expect((await set(first)).status).toBe(200);

    expect([await login(email, OLD), await login(email, 'a brand new one')]).toEqual([401, 200]);
    expect(await findToken(key)).toBeUndefined();
    expect(await (await authGet(request('get-session', 'GET', undefined, { cookie }))).json()).toBeNull();
    expect(await db.select().from(session).where(eq(session.userId, id))).toHaveLength(1); // the login two lines above
    for (const used of [first, second]) expect((await set(used, 'another new one')).status).toBe(400);
    expect(await login(email, 'another new one')).toBe(401);
  });
  it('ends with its 30 minutes', async () => {
    const { email } = await join();
    const token = tokenIn((await asks(email)).mails[0]!);
    const [{ left }] = (await db.select({ left: verification.expiresAt }).from(verification)).map(({ left: at }) => ({ left: at.getTime() - Date.now() })).slice(-1) as [{ left: number }];
    expect(left).toBeGreaterThan(29 * 60_000);
    expect(left).toBeLessThanOrEqual(30 * 60_000);
    await db.update(verification).set({ expiresAt: new Date(Date.now() - 1000) });
    expect((await set(token)).status).toBe(400);
    expect(await login(email, OLD)).toBe(200);
  });
  it('touches nobody else', async () => {
    const [one, other] = [await join(), await join()];
    const { token: key } = await createToken(other.id);
    expect((await set(tokenIn((await asks(one.email)).mails[0]!))).status).toBe(200);
    expect(await findToken(key)).toBeDefined();
    expect(await login(other.email, OLD)).toBe(200);
    expect(await db.select().from(user).where(eq(user.email, other.email))).toHaveLength(1);
  });
});

it('a fault while the keys end leaves the password and the link as they were', async () => {
  const { email, id } = await join();
  const { token } = await createToken(id);
  const { mails: [mail] } = await asks(email);
  const link = tokenIn(mail!);
  const real = db.delete.bind(db);
  const broken = vi.spyOn(db, 'delete').mockImplementation(((table: Parameters<typeof db.delete>[0]) => { if (table === apiToken) throw new Error('the connection is gone'); return real(table); }) as typeof db.delete);
  expect((await set(link)).status).toBe(503);
  broken.mockRestore();
  expect(await login(email, OLD)).toBe(200);
  expect((await set('not-a-link')).status).toBe(400);
  expect(await findToken(token)).toBeDefined(); // a made-up link ends nobody's keys
  expect((await set(link)).status).toBe(200);
  expect(await findToken(token)).toBeUndefined();
});

it('too many tries end no key', async () => {
  const { auth } = await import('@/server/auth');
  const { email, id } = await join();
  const { token } = await createToken(id);
  const { mails: [mail] } = await asks(email);
  const limit = (await auth.$context).rateLimit;
  const before = { ...limit };
  Object.assign(limit, { enabled: true, window: 60, max: 1 });
  try {
    expect((await set('not-a-link')).status).toBe(400);
    expect((await set(tokenIn(mail!))).status).toBe(429);
  } finally { Object.assign(limit, before); }
  expect(await findToken(token)).toBeDefined();
  expect(await login(email, OLD)).toBe(200);
});
