import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST as chatRoute } from '@/app/api/chat/route';
import { POST as sessionRoute } from '@/app/api/voice/session/route';
import { catalog } from '@/server/catalog';
import { newUser } from '../server/helpers';

const GOOGLE = 'generativelanguage.googleapis.com';
const context = { params: Promise.resolve({}) };
/** Every call that would leave the server. The paid model is down, so the chat wants its spare. */
const calls: { host: string; body: string }[] = [];

beforeEach(() => {
  calls.length = 0;
  vi.stubEnv('AICREDITS_API_KEY', 'test-paid');
  vi.stubEnv('GEMINI_API_KEY', 'test-free');
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const real = globalThis.fetch;
  vi.stubGlobal('fetch', async (url: string | URL | Request, init?: RequestInit) => {
    const { host, pathname } = new URL(url instanceof Request ? url.url : url);
    if (host.startsWith('localhost') || host.startsWith('127.')) return real(url, init);
    calls.push({ host, body: String(init?.body) });
    return pathname.endsWith('/auth_tokens') ? Response.json({ name: 'auth_tokens/one-session' }) : new Response('down', { status: 503 });
  });
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

const ask = async (route: typeof chatRoute, path: string, country: string | undefined, body: object = {}, who?: string, address: string = randomUUID()) => {
  const token = who ?? (await newUser()).token;
  return route(new Request(`http://localhost${path}`, {
    method: 'POST', body: JSON.stringify(body),
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', 'x-forwarded-for': address, ...(country && { 'x-vercel-ip-country': country }) },
  }), context);
};
const session = (country?: string, who?: string, address?: string) => ask(sessionRoute, '/api/voice/session', country, {}, who, address);
const chat = async (country?: string) => (await ask(chatRoute, '/api/chat', country, { id: randomUUID(), message: 'a dosa please' })).text();
const toGoogle = () => calls.filter(({ host }) => host === GOOGLE).length;

describe('people in the EEA, the United Kingdom and Switzerland', () => {
  it.each(['DE', 'FR', 'IE', 'NO', 'IS', 'LI', 'GB', 'CH', 'gb', 'RE'])('%s: no voice session, and nothing goes to the free tier of Google', async (country) => {
    const response = await session(country);
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ refusal: { code: 'OUT_OF_AREA' } });
    expect(await chat(country)).toContain('MODEL_UNAVAILABLE');
    expect(calls.length).toBeGreaterThan(0); // the paid model was asked
    expect(toGoogle()).toBe(0);
  });
  it.each(['IN', 'US', undefined])('%s: both are used', async (country) => {
    expect(await (await session(country)).json()).toEqual({ ok: true, token: 'auth_tokens/one-session', model: 'gemini-4-live' });
    expect(toGoogle()).toBe(1);
    await chat(country);
    expect(toGoogle()).toBeGreaterThan(1);
  });
  it('a country that Vercel does not know counts as one of them', async () => {
    vi.stubEnv('VERCEL', '1');
    expect((await session()).status).toBe(409);
    expect(toGoogle()).toBe(0);
  });
});

describe('the key for one session', () => {
  it('locks model, instruction, voice, both transcripts and exactly three functions, and never shows our key', async () => {
    const text = await (await session('IN')).text();
    expect(text).not.toContain('test-free');
    const { uses, expireTime, bidiGenerateContentSetup: setup } = JSON.parse(calls[0]!.body);
    expect(uses).toBe(1);
    expect(Date.parse(expireTime) - Date.now()).toBeLessThan(16 * 60_000);
    expect(setup).toMatchObject({ model: 'models/gemini-4-live', inputAudioTranscription: { mode: 'VERBATIM' }, outputAudioTranscription: {}, generationConfig: { responseModalities: ['AUDIO'] } });
    const functions = setup.tools.flatMap((tool: { functionDeclarations: { name: string; parameters?: { properties: object } }[] }) => tool.functionDeclarations);
    expect(functions.map(({ name }: { name: string }) => name)).toEqual(['ask_genie', 'open_page', 'stop_listening']);
    expect(functions.flatMap(({ parameters }: { parameters?: { properties: object } }) => Object.keys(parameters?.properties ?? {}))).toEqual(['understood', 'shown', 'language', 'page']);
    expect(setup.inputAudioTranscription.customVocabulary.length).toBeLessThanOrEqual(100);
    // Words of a kitchen about itself, and prices or ids, are no vocabulary.
    expect(calls[0]!.body).not.toMatch(/₹|\bR0\d\d|\bD0\d\d\d/);
    expect(catalog.restaurants.filter(({ description }) => calls[0]!.body.includes(description))).toEqual([]);
  });
  it('is limited for one user and for one address', async () => {
    const { token } = await newUser();
    const status: number[] = [];
    for (let i = 0; i < 13; i += 1) status.push((await session('IN', token)).status);
    expect(status).toEqual([...Array(12).fill(200), 429]);
    const address = randomUUID();
    const many = await Promise.all(Array.from({ length: 41 }, () => session('IN', undefined, address)));
    expect(many.filter((response) => response.status === 429)).toHaveLength(1);
  });
  it('needs a login or a guest', async () => {
    const response = await sessionRoute(new Request('http://localhost/api/voice/session', { method: 'POST' }), context);
    expect(response.status).toBe(401);
    expect(calls).toHaveLength(0);
  });
});
