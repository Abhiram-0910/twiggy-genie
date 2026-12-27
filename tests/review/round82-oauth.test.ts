import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { afterEach, expect, it, vi } from 'vitest';
import { GET, POST } from '@/app/api/auth/[...all]/route';
import { DELETE as disconnect } from '@/app/api/assistant-connections/[id]/route';
import { POST as mcp } from '@/app/mcp/route';
import { auth } from '@/server/auth';
import { assistantOrigin, assistantResource, matchesAssistantRedirect } from '@/server/auth-assistant-config';
import { listAssistantConnections } from '@/server/auth-assistant-connections';
import { createToken, findToken } from '@/server/tokens';
import { saveProfile } from '@/server/users';
import { PROFILE } from '../server/helpers';

const callback = 'http://127.0.0.1:38675/oauth/callback';
const verifier = () => randomBytes(32).toString('base64url');
const makePassword = verifier;

function json(path: string, value: object, cookie?: string) {
  return new Request(assistantOrigin + path, {
    method: 'POST', headers: { 'content-type': 'application/json', ...(cookie && { cookie }), origin: assistantOrigin },
    body: JSON.stringify(value),
  });
}

async function account() {
  const response = await POST(json('/api/auth/sign-up/email', {
    name: 'OAuth test user', email: `${randomUUID()}@fixture.invalid`, password: makePassword(),
  }));
  const cookie = response.headers.getSetCookie().map((line) => line.split(';')[0]).join('; ');
  expect(response.status).toBe(200);
  const userId = ((await response.json()) as { user: { id: string } }).user.id;
  await saveProfile(userId, PROFILE);
  return { cookie, userId };
}

async function register() {
  const response = await POST(json('/api/auth/oauth2/register', {
    client_name: 'OAuth test client', token_endpoint_auth_method: 'none',
    redirect_uris: ['http://127.0.0.1/oauth/callback'], grant_types: ['authorization_code', 'refresh_token'],
  }));
  expect(response.status).toBe(201);
  return ((await response.json()) as { client_id: string }).client_id;
}

async function authorization(client: string, cookie: string) {
  const code_verifier = verifier();
  const challenge = createHash('sha256').update(code_verifier).digest('base64url');
  const address = new URL('/api/auth/oauth2/authorize', assistantOrigin);
  address.search = new URLSearchParams({
    response_type: 'code', client_id: client, redirect_uri: callback,
    code_challenge: challenge, code_challenge_method: 'S256', resource: assistantResource,
    prompt: 'consent', scope: 'mcp:tools offline_access',
  }).toString();
  const response = await GET(new Request(address, { headers: { cookie, accept: 'text/html' } }));
  expect(response.status).toBe(302);
  const prompt = new URL(response.headers.get('location')!, assistantOrigin);
  expect(prompt.pathname).toBe('/assistant-consent');
  const approved = await POST(json('/api/auth/oauth2/consent', { accept: true, oauth_query: prompt.search.slice(1) }, cookie));
  expect(approved.status).toBe(200);
  const redirect = new URL(((await approved.json()) as { url: string }).url);
  const code = redirect.searchParams.get('code');
  expect(code).toBeTruthy();
  return { grant_type: 'authorization_code', client_id: client, code: code!, code_verifier, redirect_uri: callback, resource: assistantResource };
}

async function exchange(fields: Record<string, string>) {
  const response = await POST(new Request(assistantOrigin + '/api/auth/oauth2/token', {
    method: 'POST', body: new URLSearchParams(fields),
  }));
  return { status: response.status, body: (await response.json()) as { error?: string; access_token: string; refresh_token: string } };
}

function use(token: string) {
  return mcp(new Request(assistantResource, {
    method: 'POST', headers: {
      authorization: `Bearer ${token}`, 'content-type': 'application/json', accept: 'application/json, text/event-stream',
    },
    body: JSON.stringify({ jsonrpc: '2.0', method: 'tools/list', id: 1 }),
  }));
}

function end(id: string, cookie?: string) {
  const request = new Request(assistantOrigin + '/api/assistant-connections/' + id, {
    method: 'DELETE', headers: cookie ? { cookie } : {},
  });
  return disconnect(request, { params: Promise.resolve({ id }) });
}

afterEach(() => vi.unstubAllEnvs());

it('allows registered loopback ports and exact HTTPS callbacks', () => {
  expect(matchesAssistantRedirect(callback, ['http://127.0.0.1/oauth/callback'])).toBe(true);
  expect(matchesAssistantRedirect('http://localhost:39027/callback', ['http://localhost/callback'])).toBe(true);
  expect(matchesAssistantRedirect('https://claude.ai/api/mcp/auth_callback', ['https://claude.ai/api/mcp/auth_callback'])).toBe(true);
  expect(matchesAssistantRedirect(callback + '/wrong', [callback])).toBe(false);
  expect(matchesAssistantRedirect('https://claude.ai/api/mcp/auth_callback?extra=1', ['https://claude.ai/api/mcp/auth_callback'])).toBe(false);
  expect(matchesAssistantRedirect('http://example.test/callback', ['http://example.test/callback'])).toBe(false);
});

it('refuses a foreign or anonymous disconnect and refuses a prior code even after the owner reconnects', async () => {
  const [one, other] = await Promise.all([account(), account()]);
  const client = await register();
  const old = await authorization(client, one.cookie);
  const oldToken = await exchange(old);
  expect(oldToken.status).toBe(200);
  expect((await use(oldToken.body.access_token)).status).toBe(200);
  const pending = await authorization(client, one.cookie);
  const { assistants: [connection] } = await listAssistantConnections(one.userId);
  expect((await end(connection!.id)).status).toBe(401);
  expect((await end(connection!.id, other.cookie)).status).toBe(404);
  expect((await end(connection!.id, one.cookie)).status).toBe(200);
  const fresh = await authorization(client, one.cookie);
  expect(await exchange(pending)).toMatchObject({ status: 400, body: { error: 'invalid_grant' } });
  expect((await use(oldToken.body.access_token)).status).toBe(401);
  expect((await exchange(fresh)).status).toBe(200);
});

it('ends OAuth access and refresh tokens together with API keys on a real password reset', async () => {
  vi.stubEnv('MAIL_USER', 'test@fixture.invalid');
  vi.stubEnv('MAIL_APP_PASSWORD', 'fixture setting for enabling the reset route');
  const one = await account();
  const client_id = await register();
  const { body: tokens, status } = await exchange(await authorization(client_id, one.cookie));
  expect(status).toBe(200);
  const staticKey = await createToken(one.userId);
  const link = verifier();
  await (await auth.$context).internalAdapter.createVerificationValue({
    identifier: `reset-password:${link}`, value: one.userId, expiresAt: new Date(Date.now() + 60_000),
  });
  expect((await POST(json('/api/auth/reset-password', { token: link, newPassword: makePassword() }))).status).toBe(200);
  expect(await findToken(staticKey.token)).toBeUndefined();
  expect((await use(tokens.access_token)).status).toBe(401);
  expect(await exchange({ grant_type: 'refresh_token', client_id, refresh_token: tokens.refresh_token }))
    .toMatchObject({ status: 400, body: { error: 'invalid_grant' } });
  expect((await listAssistantConnections(one.userId)).assistants).toEqual([]);
});

it('enforces the OAuth registration limit in the database', async () => {
  const setting = (await auth.$context).rateLimit;
  const before = { ...setting };
  Object.assign(setting, { enabled: true });
  try {
    const statuses = [];
    for (let index = 0; index < 10; index++) {
      const request = json('/api/auth/oauth2/register', { redirect_uris: [callback], token_endpoint_auth_method: 'none' });
      request.headers.set('x-forwarded-for', '192.0.2.82');
      statuses.push((await POST(request)).status);
    }
    expect(statuses).toEqual([...Array.from({ length: 8 }, () => 201), 429, 429]);
  } finally {
    Object.assign(setting, before);
  }
});
