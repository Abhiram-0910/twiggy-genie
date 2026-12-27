import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { GET, POST } from '@/app/api/auth/[...all]/route';
import { GET as readProfile } from '@/app/api/profile/route';
import { POST as makeToken } from '@/app/api/tokens/route';
import { POST as mcp } from '@/app/mcp/route';
import { auth } from '@/server/auth';
import { assistantPrompt } from '@/server/auth-assistant-pages';
import { assistantOrigin, assistantResource } from '@/server/auth-assistant-config';
import { assistantDiscovery } from '@/server/auth-assistant-discovery';
import { saveProfile } from '@/server/users';
import { PROFILE } from '../server/helpers';

/** The lead looks at a sign-in that he did not write: every request here is one that a stranger can send. */
const callback = 'https://assistant.example/callback';
const verifier = () => randomBytes(32).toString('base64url');
const challengeOf = (text: string) => createHash('sha256').update(text).digest('base64url');
const post = (path: string, value: object, headers: Record<string, string> = {}) => POST(new Request(assistantOrigin + path, { method: 'POST', headers: { 'content-type': 'application/json', origin: assistantOrigin, ...headers }, body: JSON.stringify(value) }));

async function account(withProfile = true) {
  const response = await post('/api/auth/sign-up/email', { name: 'Someone', email: `${randomUUID()}@fixture.invalid`, password: verifier() });
  const { user } = await response.json() as { user: { id: string } };
  if (withProfile) await saveProfile(user.id, PROFILE);
  return response.headers.getSetCookie().map((line) => line.split(';')[0]).join('; ');
}
const register = async (over: object = {}) => post('/api/auth/oauth2/register', { client_name: 'An assistant', token_endpoint_auth_method: 'none', redirect_uris: [callback], ...over });
const clientOf = async (over: object = {}) => ((await (await register(over)).json()) as { client_id: string }).client_id;

function ask(client_id: string, cookie: string, over: Record<string, string | undefined> = {}) {
  const fields = { response_type: 'code', client_id, redirect_uri: callback, code_challenge: challengeOf('x'.repeat(43)), code_challenge_method: 'S256', resource: assistantResource, prompt: 'consent', scope: 'mcp:tools offline_access', state: 's1', ...over };
  const query = new URLSearchParams(Object.entries(fields).filter((entry): entry is [string, string] => entry[1] !== undefined));
  return GET(new Request(`${assistantOrigin}/api/auth/oauth2/authorize?${query}`, { headers: { cookie, accept: 'text/html' } }));
}
async function codeFor(client_id: string, cookie: string, code_verifier: string) {
  const prompt = new URL((await ask(client_id, cookie, { code_challenge: challengeOf(code_verifier) })).headers.get('location')!, assistantOrigin);
  const approved = await post('/api/auth/oauth2/consent', { accept: true, oauth_query: prompt.search.slice(1) }, { cookie });
  return new URL(((await approved.json()) as { url: string }).url).searchParams.get('code')!;
}
async function exchange(fields: Record<string, string>) {
  const response = await POST(new Request(`${assistantOrigin}/api/auth/oauth2/token`, { method: 'POST', body: new URLSearchParams({ grant_type: 'authorization_code', redirect_uri: callback, resource: assistantResource, ...fields }) }));
  return { status: response.status, body: (await response.json()) as { access_token?: string; refresh_token?: string; error?: string } };
}
const use = (token: string) => mcp(new Request(assistantResource, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', accept: 'application/json, text/event-stream' }, body: JSON.stringify({ jsonrpc: '2.0', method: 'tools/list', id: 1 }) }));
/** As Next.js hands an address to a page: a repeated parameter is a list. */
const pageInput = (query: string) => { const params = new URLSearchParams(query); return Object.fromEntries([...new Set(params.keys())].map((key) => { const all = params.getAll(key); return [key, all.length > 1 ? all : all[0]!]; })); };
/** Nothing that a stranger could use leaves the server: no code in any address. */
const givesNoCode = async (response: Response) => { expect(`${response.headers.get('location')} ${await response.text()}`).not.toMatch(/[?&]code=/); };

// Under NODE_ENV=test the login library looks at no origin. In production it does, so here too.
beforeAll(async () => { (await auth.$context as { skipOriginCheck: unknown }).skipOriginCheck = false; });

describe('asking for a code', () => {
  it.each([
    ['an address that was never registered', { redirect_uri: 'https://evil.example/callback' }], ['the registered address with more behind it', { redirect_uri: `${callback}/../steal` }], ['the registered address with a user in it', { redirect_uri: 'https://assistant.example@evil.example/callback' }], ['the address as plain http', { redirect_uri: 'http://assistant.example/callback' }],
  ])('%s: the browser is not sent there', async (_, over) => {
    const response = await ask(await clientOf(), await account(), over);
    expect(new URL(response.headers.get('location') ?? '/', assistantOrigin).host).toBe(new URL(assistantOrigin).host);
    await givesNoCode(response);
  });
  it.each([['without PKCE', { code_challenge: undefined, code_challenge_method: undefined }], ['with plain PKCE', { code_challenge: 'x'.repeat(43), code_challenge_method: 'plain' }], ['for another server', { resource: 'https://other.example/mcp' }], ['for an unknown client', { client_id: 'nobody' }], ['with more rights than there are', { scope: 'mcp:tools admin' }]])('%s: no code', async (_, over) => {
    await givesNoCode(await ask(await clientOf(), await account(), over));
  });
  it.each([['javascript:alert(1)'], ['data:text/html,x'], ['http://evil.example/cb'], ['https://a.example/cb#x'], ['https://user:pass@a.example/cb'], ['myapp://cb']])('nobody can register %s', async (uri) => expect((await register({ redirect_uris: [uri] })).status).toBe(400));
});

it('a name that the database cannot hold is a fault of the client, not of ours', async () => {
  const answer = await register({ client_name: 'a\u0000b' });
  expect(answer.status).toBe(400);
  expect(await answer.json()).toMatchObject({ error: 'invalid_client_metadata' });
});

it('registers the supported subset of a client’s grants', async () => {
  const answer = await register({ grant_types: ['authorization_code', 'refresh_token', 'urn:ietf:params:oauth:grant-type:jwt-bearer'] });
  expect(answer.status).toBe(201);
  expect(await answer.json()).toMatchObject({ grant_types: ['authorization_code', 'refresh_token'] });
});

it.each([
  'https://chatgpt.com/connector/oauth/callback-test-82',
  'https://chatgpt.com/connector_platform_oauth_redirect',
  'https://claude.ai/api/mcp/auth_callback',
])('uses the exact registered hosted callback %s and returns the advertised issuer', async (redirect_uri) => {
  const client_id = await clientOf({ redirect_uris: [redirect_uri] });
  const cookie = await account();
  const code_verifier = verifier();
  const request = await ask(client_id, cookie, { redirect_uri, code_challenge: challengeOf(code_verifier) });
  const consent = new URL(request.headers.get('location')!, assistantOrigin);
  expect(consent.pathname).toBe('/assistant-consent');
  const approved = await post('/api/auth/oauth2/consent', { accept: true, oauth_query: consent.search.slice(1) }, { cookie });
  const redirect = new URL(((await approved.json()) as { url: string }).url);
  expect(redirect.origin + redirect.pathname).toBe(redirect_uri);
  const metadata = await assistantDiscovery(new Request(`${assistantOrigin}/.well-known/oauth-authorization-server/api/auth`));
  const issuer = await metadata.json();
  expect(issuer).toMatchObject({
    authorization_response_iss_parameter_supported: true,
    code_challenge_methods_supported: ['S256'],
    token_endpoint_auth_methods_supported: expect.arrayContaining(['none']),
    client_id_metadata_document_supported: true,
  });
  const protectedResource = await assistantDiscovery(new Request(`${assistantOrigin}/.well-known/oauth-protected-resource/mcp`));
  expect(await protectedResource.json()).toMatchObject({ resource: assistantResource, authorization_servers: [issuer.issuer] });
  expect(redirect.searchParams.get('iss')).toBe(issuer.issuer);
  expect(redirect.searchParams.get('state')).toBe('s1');
  const code = redirect.searchParams.get('code')!;
  expect((await exchange({ client_id, code, code_verifier, redirect_uri })).status).toBe(200);
  const wrong = await ask(client_id, cookie, { redirect_uri: redirect_uri + '-other' });
  expect(new URL(wrong.headers.get('location') ?? '/', assistantOrigin).origin).toBe(assistantOrigin);
  await givesNoCode(wrong);
});

describe('using a code', () => {
  it('works once, and the second use ends what the first one brought', async () => {
    const [client_id, cookie, code_verifier] = [await clientOf(), await account(), verifier()];
    const code = await codeFor(client_id, cookie, code_verifier);
    const first = await exchange({ client_id, code, code_verifier });
    expect(first.status).toBe(200);
    const second = await exchange({ client_id, code, code_verifier });
    expect(second.status).toBeGreaterThanOrEqual(400);
    expect(second.body.access_token).toBeUndefined();
  });
  it('needs the right verifier, client and address', async () => {
    const [client_id, cookie, code_verifier, stranger] = [await clientOf(), await account(), verifier(), await clientOf()];
    const wrong: Record<string, string>[] = [{ code_verifier: verifier() }, { code_verifier: '' }, { client_id: stranger }, { redirect_uri: 'https://evil.example/callback' }, { resource: 'https://other.example/mcp' }];
    for (const over of wrong) {
      const code = await codeFor(client_id, cookie, code_verifier);
      const answer = await exchange({ client_id, code, code_verifier, ...over });
      expect(answer.status, JSON.stringify(over)).toBeGreaterThanOrEqual(400);
      expect(answer.body.access_token).toBeUndefined();
    }
  });
  it('a refresh token works once and only for its client', async () => {
    const [client_id, cookie, code_verifier, stranger] = [await clientOf(), await account(), verifier(), await clientOf()];
    const { body } = await exchange({ client_id, code: await codeFor(client_id, cookie, code_verifier), code_verifier });
    const again = (id: string) => exchange({ grant_type: 'refresh_token', client_id: id, refresh_token: body.refresh_token! });
    expect((await again(stranger)).status).toBeGreaterThanOrEqual(400);
    const rotated = await again(client_id);
    expect(rotated.status).toBe(200);
    expect(rotated.body.refresh_token).not.toBe(body.refresh_token);
    const retried = await again(client_id);
    expect(retried.status).toBe(200);
    expect(retried.body.refresh_token).toBe(rotated.body.refresh_token);
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(Date.now() + 31_000);
      expect((await again(client_id)).status).toBeGreaterThanOrEqual(400);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('what a token opens', () => {
  it('only /mcp: not the profile, and it makes no key', async () => {
    const [client_id, cookie, code_verifier] = [await clientOf(), await account(), verifier()];
    const { body } = await exchange({ client_id, code: await codeFor(client_id, cookie, code_verifier), code_verifier });
    expect((await use(body.access_token!)).status).toBe(200);
    expect((await use(body.refresh_token!)).status).toBe(401);
    const headers = { authorization: `Bearer ${body.access_token!}` };
    expect((await readProfile(new Request(`${assistantOrigin}/api/profile`, { headers }), { params: Promise.resolve({}) })).status).toBe(401);
    expect((await makeToken(new Request(`${assistantOrigin}/api/tokens`, { method: 'POST', headers }), { params: Promise.resolve({}) })).status).toBe(401);
  });
});

describe('the page that asks', () => {
  const queryOf = async (client_id: string, cookie: string) => new URL((await ask(client_id, cookie)).headers.get('location')!, assistantOrigin).search.slice(1);
  it('allows ten minutes for the signed page', async () => {
    const query = await queryOf(await clientOf(), await account());
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      const start = Date.now();
      vi.setSystemTime(start + 9 * 60_000);
      expect(await assistantPrompt(pageInput(query))).not.toBeNull();
      vi.setSystemTime(start + 10 * 60_000 + 1_000);
      expect(await assistantPrompt(pageInput(query))).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
  it('will not issue a code before the account has food rules', async () => {
    const cookie = await account(false);
    const oauth_query = await queryOf(await clientOf(), cookie);
    const response = await post('/api/auth/oauth2/consent', { accept: true, oauth_query }, { cookie });
    expect(response.status).toBe(400);
    await givesNoCode(response);
  });
  it('shows a stranger\'s name without the characters that turn or hide text, and the host that gets the code', async () => {
    const client_id = await clientOf({ client_name: 'Twiggy\u202E lagel\u200B<b>x</b>' });
    const shown = await assistantPrompt(pageInput(await queryOf(client_id, await account())));
    expect(shown).toMatchObject({ host: 'assistant.example', local: false });
    expect(shown!.name).not.toMatch(/\p{C}/u);
  });
  it('takes no request that was changed on the way, and no yes from another site or without a login', async () => {
    const [client_id, cookie] = [await clientOf(), await account()];
    const query = await queryOf(client_id, cookie);
    const changed = query.replace(encodeURIComponent(callback), encodeURIComponent('https://evil.example/callback'));
    expect(changed).not.toBe(query);
    expect(await assistantPrompt(pageInput(query))).not.toBeNull();
    expect(await assistantPrompt(pageInput(changed))).toBeNull();
    for (const [oauth_query, headers] of [[changed, { cookie }], [query, {}], [query, { cookie, origin: 'https://evil.example' }]] as [string, Record<string, string>][]) {
      const response = await post('/api/auth/oauth2/consent', { accept: true, oauth_query }, headers);
      expect(response.status, JSON.stringify(headers)).toBeGreaterThanOrEqual(400);
      await givesNoCode(response);
    }
  });
  it('a no brings no code', async () => {
    const [client_id, cookie] = [await clientOf(), await account()];
    const response = await post('/api/auth/oauth2/consent', { accept: false, oauth_query: await queryOf(client_id, cookie) }, { cookie });
    const redirect = new URL(((await response.clone().json()) as { url: string }).url);
    expect(redirect.searchParams.get('error')).toBe('access_denied');
    expect(redirect.searchParams.get('iss')).toBe(assistantOrigin + '/api/auth');
    await givesNoCode(response);
  });
});
