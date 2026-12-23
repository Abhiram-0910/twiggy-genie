import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

const origin = 'http://127.0.0.1:3001';
const account = { name: 'Ordering tester', email: `${randomUUID()}@example.invalid`, password: randomUUID() };
const get = (path, cookie) => fetch(origin + path, { headers: cookie ? { cookie } : {}, signal: AbortSignal.timeout(10_000) });
const send = (path, method, body, cookie) => fetch(origin + path, {
  method, body: JSON.stringify(body), headers: { origin, 'content-type': 'application/json', ...(cookie && { cookie }) },
  signal: AbortSignal.timeout(10_000),
});
const home = await get('/');
assert.equal(home.status, 200);
assert.match(home.headers.get('content-security-policy'), /frame-ancestors 'none'/);
assert.equal(home.headers.get('x-content-type-options'), 'nosniff');
assert.equal(home.headers.get('x-frame-options'), 'DENY');
console.log('GET / → 200, content and frame headers present');
for (const path of ['/api/cart', '/api/profile', '/api/orders', '/api/orders/unknown/stream', '/api/group', '/mcp']) {
  assert.equal((await get(path)).status, 401, path);
}
console.log('Six guarded reads, including order stream and MCP → 401 without a login');

const signedUp = await send('/api/auth/sign-up/email', 'POST', account);
assert.equal(signedUp.status, 200, 'sign-up');
const signedIn = await send('/api/auth/sign-in/email', 'POST', { email: account.email, password: account.password });
assert.equal(signedIn.status, 200, 'sign-in');
const cookies = signedIn.headers.getSetCookie();
assert.ok(cookies.some((cookie) => /session_token=.*;.*HttpOnly/i.test(cookie)), 'session cookie is HttpOnly');
assert.ok(cookies.some((cookie) => /SameSite=Lax/i.test(cookie)), 'session cookie is SameSite=Lax');
const cookie = cookies.map((value) => value.split(';')[0]).join('; ');
const profile = { city: 'Bengaluru', diet: 'veg', allergens: ['groundnuts'], budget: 500, address: { text: 'Catalogue test address', lat: 12.97, lng: 77.59 } };
const saved = await send('/api/profile', 'PUT', profile, cookie);
assert.equal(saved.status, 200);
const stored = await (await get('/api/profile', cookie)).json();
assert.deepEqual(stored.profile, { ...profile, allergens: ['peanut'], unlabelled_allergies: [] });
assert.equal((await get('/api/cart', cookie)).status, 200);
console.log('Sign-up, sign-in, authenticated profile write and cart read → 200');
console.log('Session cookie → HttpOnly and SameSite=Lax');

const invalid = await send('/api/cart', 'POST', { dish_id: 'D0001', quantity: -1 }, cookie);
assert.equal(invalid.status, 400);
const summary = await invalid.json();
assert.equal(summary.refusal.code, 'INVALID_INPUT');
assert.ok(!Object.hasOwn(summary, 'stack') && !Object.hasOwn(summary.refusal, 'stack'));
console.log('Invalid quantity → 400 INVALID_INPUT with a public refusal');

let denied = 0;
for (let attempt = 0; attempt < 6; attempt++) {
  const rejected = await send('/api/auth/sign-in/email', 'POST', { email: account.email, password: randomUUID() });
  if (rejected.status === 429) break;
  assert.equal(rejected.status, 401);
  denied++;
}
assert.ok(denied > 0 && denied < 6, 'the production login limiter stops repeated failed test logins');
console.log(`Login limiter → 429 after ${denied} rejected sign-ins for the local test account`);
