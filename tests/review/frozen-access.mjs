import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { promisify } from 'node:util';

const origin = process.env.BASE_URL ?? 'http://127.0.0.1:3001';
const run = promisify(execFile);

function call(path, { method = 'GET', body, cookie } = {}) {
  return fetch(origin + path, {
    method,
    headers: { origin, ...(body && { 'content-type': 'application/json' }), ...(cookie && { cookie }) },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(8_000),
  });
}

const auth = (path, body, cookie) => call(`/api/auth/${path}`, { method: 'POST', body, cookie });
const cookieOf = (response) => response.headers.getSetCookie().map((value) => value.split(';')[0]).join('; ');

test('the public login surface supports the four app operations and closes account management', async () => {
  const account = { email: `${randomUUID()}@example.invalid`, password: randomUUID(), name: 'Local review account' };
  const made = await auth('sign-up/email', account);
  assert.equal(made.status, 200);
  const signedIn = await auth('sign-in/email', { email: account.email, password: account.password });
  assert.equal(signedIn.status, 200);
  const cookie = cookieOf(signedIn);
  assert.equal((await call('/api/auth/get-session', { cookie })).status, 200);
  assert.equal((await auth('sign-out', {}, cookie)).status, 200);
  const signedOut = await call('/api/auth/get-session', { cookie });
  assert.equal(await signedOut.json(), null);

  for (const path of ['change-password', 'change-email', 'delete-user', 'list-sessions', 'revoke-sessions', 'unknown']) {
    const response = await call(`/api/auth/${path}`);
    assert.equal(response.status, 404, path);
    assert.deepEqual(await response.json(), { code: 'NOT_FOUND', message: 'Not found' });
  }
});

async function provision(email, password) {
  const response = await auth('sign-up/email', { email, password, name: 'Independent local review account' });
  assert.equal(response.status, 200);
  const cookie = cookieOf(response);
  const profile = { city: 'Delhi', diet: 'nonveg', allergens: [], budget: 900, address: null };
  assert.equal((await call('/api/profile', { method: 'PUT', body: profile, cookie })).status, 200);
  return cookie;
}

async function accountProfile(cookie) {
  const response = await call('/api/profile', { cookie });
  assert.equal(response.status, 200);
  return (await response.json()).profile;
}

test('demo provisioning leaves an account with another password alone and puts the rules of its own one back', async () => {
  const password = randomUUID();
  const matching = await provision('veg@demo.twiggy.example', password);
  const different = await provision('jain@demo.twiggy.example', randomUUID());
  const differentBefore = await accountProfile(different);

  await assert.rejects(run('npm', ['run', 'demo:accounts'], {
    env: { ...process.env, DEMO_URL: origin, DEMO_PASSWORD: password },
    timeout: 50_000,
  }), (error) => {
    assert.equal(error.code, 1);
    assert.match(error.stderr, /jain@demo\.twiggy\.example: sign-up \d+, log-in 401/);
    assert.doesNotMatch(`${error.stdout}${error.stderr}`, new RegExp(password));
    return true;
  });
  assert.deepEqual(await accountProfile(different), differentBefore, 'the different-password collision is left intact');
  // The same address and the same password: that is the demo account itself, and a second run is there to restore it.
  assert.equal((await accountProfile(matching)).diet, 'veg');
});
