import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';
import { expect, it, vi } from 'vitest';
import { GET, POST } from '@/app/api/auth/[...all]/route';
import { POST as mcp } from '@/app/mcp/route';
import { assistantOrigin, assistantResource } from '@/server/auth-assistant-config';
import { saveProfile } from '@/server/users';
import { PROFILE } from '../server/helpers';

const mock = vi.hoisted(() => ({ jwk: {} as object }));
vi.mock('@better-auth/cimd/node', () => ({
  async fetchClientMetadataResource(url: string) {
    if (String(url) === 'https://chatgpt.com/oauth/jwks.json') return Response.json({ keys: [mock.jwk] });
    if (String(url) !== 'https://chatgpt.com/oauth/client.json') return new Response(null, { status: 404 });
    return Response.json({
      client_id: 'https://chatgpt.com/oauth/client.json', client_name: 'ChatGPT',
      redirect_uris: ['https://chatgpt.com/connector_platform_oauth_redirect'],
      token_endpoint_auth_method: 'private_key_jwt',
      token_endpoint_auth_methods_supported: ['none', 'private_key_jwt'],
      token_endpoint_auth_signing_alg: 'RS256',
      grant_types: ['authorization_code', 'refresh_token', 'urn:ietf:params:oauth:grant-type:jwt-bearer'],
      response_types: ['code'], jwks_uri: 'https://chatgpt.com/oauth/jwks.json',
    });
  },
}));

const client_id = 'https://chatgpt.com/oauth/client.json';
const redirect_uri = 'https://chatgpt.com/connector_platform_oauth_redirect';
const tokenEndpoint = `${assistantOrigin}/api/auth/oauth2/token`;
const browserRequest = (path: string, body: object, cookie?: string) => new Request(assistantOrigin + path, {
  method: 'POST', headers: { 'content-type': 'application/json', origin: assistantOrigin, ...(cookie && { cookie }) },
  body: JSON.stringify(body),
});

it('uses ChatGPT’s CIMD public-key method to authorize access to the MCP tools', async () => {
  // Transport fixture for the operator's public metadata and JWKS. Better Auth handles the full exchange.
  const { privateKey, publicKey } = await generateKeyPair('RS256');
  mock.jwk = { ...await exportJWK(publicKey), kid: 'fixture', use: 'sig', alg: 'RS256' };
  const account = await POST(browserRequest('/api/auth/sign-up/email', {
    name: 'OAuth test user', email: `${randomUUID()}@fixture.invalid`, password: randomBytes(20).toString('hex'),
  }));
  expect(account.status).toBe(200);
  const cookie = account.headers.getSetCookie().map((part) => part.split(';')[0]).join('; ');
  const { user } = await account.json() as { user: { id: string } };
  await saveProfile(user.id, PROFILE);

  const code_verifier = randomBytes(32).toString('base64url');
  const authorization = new URL('/api/auth/oauth2/authorize', assistantOrigin);
  authorization.search = new URLSearchParams({
    client_id, redirect_uri, response_type: 'code', code_challenge_method: 'S256',
    code_challenge: createHash('sha256').update(code_verifier).digest('base64url'),
    scope: 'mcp:tools offline_access', resource: assistantResource, state: randomUUID(),
  }).toString();
  const start = await GET(new Request(authorization, { headers: { cookie, accept: 'text/html' } }));
  expect(start.status).toBe(302);
  const consent = new URL(start.headers.get('location')!, assistantOrigin);
  expect(consent.pathname).toBe('/assistant-consent');
  const result = await POST(browserRequest('/api/auth/oauth2/consent', { accept: true, oauth_query: consent.search.slice(1) }, cookie));
  expect(result.status).toBe(200);
  const callback = new URL(((await result.json()) as { url: string }).url);
  expect(callback.origin + callback.pathname).toBe(redirect_uri);
  expect(callback.searchParams.get('iss')).toBe(assistantOrigin + '/api/auth');
  const code = callback.searchParams.get('code');
  expect(code).toBeTruthy();

  const client_assertion = await new SignJWT({})
    .setProtectedHeader({ alg: 'RS256', kid: 'fixture' }).setIssuer(client_id).setSubject(client_id)
    .setAudience(tokenEndpoint).setIssuedAt().setExpirationTime('2m').setJti(randomUUID()).sign(privateKey);
  const exchanged = await POST(new Request(tokenEndpoint, {
    method: 'POST', body: new URLSearchParams({
      grant_type: 'authorization_code', client_id, code: code!, code_verifier, redirect_uri, resource: assistantResource,
      client_assertion_type: 'urn:ietf:params:oauth:client-assertion-type:jwt-bearer', client_assertion,
    }),
  }));
  expect(exchanged.status).toBe(200);
  const { access_token } = await exchanged.json() as { access_token: string };
  const tools = await mcp(new Request(assistantResource, {
    method: 'POST',
    headers: { authorization: `Bearer ${access_token}`, 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
    body: JSON.stringify({ jsonrpc: '2.0', method: 'tools/list', id: 1 }),
  }));
  expect(tools.status).toBe(200);
});
