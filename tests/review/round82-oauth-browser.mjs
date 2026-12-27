import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { Client, StreamableHTTPClientTransport, UnauthorizedError } from '@modelcontextprotocol/client';
import { chromium } from '@playwright/test';

const origin = process.env.UI_URL ?? 'http://127.0.0.1:3001';
const serverUrl = new URL('/mcp', origin);
const callbackUrl = 'http://127.0.0.1:39821/oauth/callback';
const password = randomBytes(18).toString('base64url');
const profile = { city: 'Bengaluru', diet: 'veg', allergens: ['peanut'], budget: 500 };
const rand = () => randomBytes(12).toString('hex');

function providerFor(name) {
  return {
    redirectUrl: callbackUrl,
    clientMetadata: {
      client_name: name,
      redirect_uris: [callbackUrl],
      token_endpoint_auth_method: 'none',
      grant_types: ['authorization_code', 'refresh_token'],
      scope: 'mcp:tools offline_access',
    },
    state: () => rand(),
    clientInformation() { return this.registered; },
    saveClientInformation(info) { this.registered = info; },
    saveTokens(tokens) { this.issued = tokens; },
    tokens() { return this.issued; },
    redirectToAuthorization(url) { this.authorizeAt = url; },
    saveCodeVerifier(verifier) { this.verifier = verifier; },
    codeVerifier() { return this.verifier; },
    saveDiscoveryState(state) { this.discovery = state; },
    discoveryState() { return this.discovery; },
  };
}

function transport(provider) {
  return new StreamableHTTPClientTransport(serverUrl, typeof provider === 'string'
    ? { requestInit: { headers: { authorization: `Bearer ${provider}` } } }
    : { authProvider: provider });
}

function rpc(token) {
  return fetch(serverUrl, {
    method: 'POST',
    headers: {
      ...(token && { authorization: `Bearer ${token}` }),
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
  });
}

async function exchange(fields) {
  const response = await fetch(new URL('/api/auth/oauth2/token', origin), {
    method: 'POST',
    body: new URLSearchParams(fields),
  });
  return { status: response.status, body: await response.json() };
}

async function fillAccount(page, email, register) {
  if (register) {
    await page.getByRole('link', { name: 'I am new here' }).click();
    await page.getByLabel('Your name').fill('Local OAuth check');
  }
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: register ? 'Create my account' : 'Log in', exact: true }).click();
}

async function startFlow(browser, name, register, asGuest = false) {
  const client = new Client({ name, version: '1' });
  const provider = providerFor(name);
  const http = transport(provider);
  await assert.rejects(client.connect(http), UnauthorizedError);
  assert.equal(provider.authorizeAt.searchParams.get('code_challenge_method'), 'S256');
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  if (asGuest) {
    const guest = await ctx.request.post(new URL('/api/eval/token', origin).href, { data: profile });
    assert.ok(guest.ok());
    const { token } = await guest.json();
    await page.goto(new URL('/assistants', origin).href);
    await page.evaluate((value) => localStorage.setItem('twiggy_guest_token', value), token);
  }
  await ctx.route(callbackUrl + '*', (route) => route.fulfill({ status: 200, body: 'Local client callback' }));
  const email = `oauth-${rand()}@example.test`;
  if (!register) {
    const made = await fetch(new URL('/api/auth/sign-up/email', origin), {
      method: 'POST', headers: { 'content-type': 'application/json', origin },
      body: JSON.stringify({ name: 'Existing OAuth check', email, password }),
    });
    assert.ok(made.ok, `create account status ${made.status}`);
  }
  await page.goto(provider.authorizeAt.toString());
  await fillAccount(page, email, register);
  if (!asGuest) {
    await page.getByRole('heading', { name: 'Your food rules' }).waitFor();
    assert.equal(await page.getByRole('button', { name: 'Allow', exact: true }).count(), 0);
    await page.getByLabel('City', { exact: true }).selectOption(profile.city);
    await page.getByLabel('Diet', { exact: true }).selectOption(profile.diet);
    await page.getByRole('checkbox', { name: 'peanut', exact: true }).check();
    await page.getByRole('button', { name: 'Save and continue' }).click();
  }
  await page.getByRole('heading', { name: 'Allow this connection?' }).waitFor();
  assert.ok(await page.getByText(name, { exact: true }).isVisible());
  assert.ok(await page.getByText('127.0.0.1:39821', { exact: true }).isVisible());
  assert.ok(await page.getByText(/address is on your device/).isVisible());
  const saved = await ctx.request.get(new URL('/api/profile', origin).href);
  assert.ok(saved.ok(), `read profile status ${saved.status()}`);
  const { profile: stored } = await saved.json();
  assert.equal(stored.city, profile.city);
  assert.equal(stored.diet, profile.diet);
  assert.deepEqual(stored.allergens, profile.allergens);
  if (asGuest) assert.equal(stored.budget, profile.budget);
  await page.waitForFunction(() => !localStorage.getItem('twiggy_guest_token'));
  return { provider, client, ctx, page, http };
}

async function completeFlow(flow, negativeChecks = false) {
  const { page, provider, http } = flow;
  await page.getByRole('button', { name: 'Allow', exact: true }).click();
  await page.waitForURL(callbackUrl + '*');
  const callback = new URL(page.url());
  const code = callback.searchParams.get('code');
  assert.ok(code);
  assert.equal(callback.searchParams.get('state'), provider.authorizeAt.searchParams.get('state'));
  const fields = {
    grant_type: 'authorization_code', code, redirect_uri: callbackUrl, resource: serverUrl.href,
    client_id: provider.registered.client_id, code_verifier: provider.verifier,
  };
  if (negativeChecks) {
    for (const change of [{ code_verifier: randomBytes(32).toString('base64url') }, { redirect_uri: callbackUrl + '-other' }]) {
      const refused = await exchange({ ...fields, ...change });
      assert.equal(refused.status, 400);
      assert.equal(refused.body.error, 'invalid_grant');
    }
    console.log('Wrong verifier and wrong exchange redirect refused');
  }
  await http.finishAuth(code, callback.searchParams.get('iss') ?? undefined);
  const signedIn = new Client({ name: 'SDK browser test', version: '1' });
  await signedIn.connect(transport(provider));
  assert.equal((await signedIn.listTools()).tools.length, 9);
  return { signedIn, fields };
}

const clue = await rpc();
assert.equal(clue.status, 401);
const metadataUrl = clue.headers.get('www-authenticate').match(/resource_metadata="([^"]+)"/)[1];
const metadata = await fetch(metadataUrl).then((r) => r.json());
assert.equal(metadata.resource, serverUrl.href);
assert.equal(metadata.authorization_servers.length, 1);
const issuer = new URL(metadata.authorization_servers[0]);
const discovery = await fetch(new URL(`/.well-known/oauth-authorization-server${issuer.pathname}`, issuer)).then((r) => r.json());
assert.deepEqual(discovery.code_challenge_methods_supported, ['S256']);
assert.equal(discovery.client_id_metadata_document_supported, true);
assert.ok(discovery.registration_endpoint);
assert.ok(discovery.token_endpoint_auth_methods_supported.includes('none'));
assert.equal((await rpc(`foreign-${rand()}`)).status, 401);
const direct = await fetch(serverUrl, { headers: { accept: 'text/html' }, redirect: 'manual' });
assert.equal(direct.status, 307);
assert.equal(direct.headers.get('location'), '/assistants');
assert.equal((await fetch(serverUrl, { headers: { accept: 'text/event-stream' } })).status, 401);
console.log('OAuth discovery, browser redirect and foreign-token refusal');

const browser = await chromium.launch({ headless: true, executablePath: process.env.TWIGGY_TEST_CHROMIUM });
try {
  const first = await startFlow(browser, 'Round 82 first client', true, true);
  const second = await startFlow(browser, 'Round 82 second client', false);
  const { signedIn: one, fields } = await completeFlow(first, true);
  const { signedIn: two, fields: secondFields } = await completeFlow(second);
  const added = await one.callTool({ name: 'add_to_cart', arguments: { dish_id: 'D0001' } });
  assert.equal(added.structuredContent.ok, true);
  const own = await one.callTool({ name: 'view_cart', arguments: {} });
  const foreign = await two.callTool({ name: 'view_cart', arguments: {} });
  assert.equal(own.structuredContent.items.length, 1);
  assert.equal(foreign.structuredContent.items.length, 0);
  const preview = await one.callTool({ name: 'preview_order', arguments: {} });
  assert.equal(preview.structuredContent.ok, true);
  const confirmation_id = preview.structuredContent.confirmation_id;
  const foreignOrder = await two.callTool({ name: 'place_order', arguments: { confirmation_id } });
  assert.equal(foreignOrder.structuredContent.refusal.code, 'CONFIRMATION_INVALID');
  const order = await one.callTool({ name: 'place_order', arguments: { confirmation_id } });
  assert.equal(order.structuredContent.ok, true);
  assert.equal(order.structuredContent.total, 343);
  console.log('SDK sign-up carried guest rules, existing-account login required food rules, 9 tools, one order and two isolated carts');

  const oldRefresh = first.provider.issued.refresh_token;
  assert.ok(oldRefresh);
  const refreshRequest = {
    grant_type: 'refresh_token', refresh_token: oldRefresh,
    resource: serverUrl.href, client_id: first.provider.registered.client_id,
  };
  const rotated = await exchange(refreshRequest);
  assert.equal(rotated.status, 200);
  assert.notEqual(rotated.body.refresh_token, oldRefresh);
  const retried = await exchange(refreshRequest);
  assert.equal(retried.status, 200);
  assert.equal(retried.body.refresh_token, rotated.body.refresh_token);
  assert.equal((await rpc(rotated.body.access_token)).status, 200);
  assert.equal((await fetch(new URL('/api/profile', origin), {
    headers: { authorization: `Bearer ${rotated.body.access_token}` },
  })).status, 401);
  await first.page.goto(new URL('/profile', origin).href);
  // Profile's email login and password remain private to the web session.
  await first.page.getByRole('button', { name: 'Disconnect Round 82 first client' }).click();
  await first.page.getByText('Assistant disconnected.', { exact: true }).waitFor();
  assert.equal((await rpc(rotated.body.access_token)).status, 401);
  assert.equal((await exchange({ ...refreshRequest, refresh_token: rotated.body.refresh_token })).body.error, 'invalid_grant');
  assert.equal((await rpc(second.provider.issued.access_token)).status, 200);
  const replayBeforeRevocation = await exchange(secondFields);
  assert.equal(replayBeforeRevocation.status, 400);
  assert.equal(replayBeforeRevocation.body.error, 'invalid_grant');
  assert.equal((await exchange(refreshRequest)).body.error, 'invalid_grant');
  const replay = await exchange(fields);
  assert.equal(replay.status, 400);
  assert.equal(replay.body.error, 'invalid_grant');
  console.log('Refresh rotation, MCP-only access, individual disconnect, old refresh and code refused');

  const cancelled = await startFlow(browser, 'Round 82 cancelled client', false);
  await cancelled.page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await cancelled.page.waitForURL(callbackUrl + '*');
  const denied = new URL(cancelled.page.url());
  assert.equal(denied.searchParams.get('error'), 'access_denied');
  assert.equal(denied.searchParams.get('code'), null);
  console.log('Cancel sends access_denied without an authorization code');
} finally {
  await browser.close();
}
