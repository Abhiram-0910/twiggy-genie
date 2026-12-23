// DEMO_PASSWORD=<at least 8 characters> npm run demo:accounts
// Makes the three test logins of the README through the normal sign-up of a running app (DEMO_URL, default http://localhost:3000).
// A second run logs in instead and puts their rules back, because everybody who has the login can change them.
export {}; // a module, so that it may await
const url = new URL(process.env.DEMO_URL ?? 'http://localhost:3000').origin;
const password = process.env.DEMO_PASSWORD ?? '';
if (password.length < 8) throw new Error('Set DEMO_PASSWORD, at least 8 characters. It is stored nowhere in the repo.');

const ACCOUNTS = [
  { email: 'veg@demo.twiggy.example', name: 'Demo veg, no peanut', profile: { city: 'Bengaluru', diet: 'veg', allergens: ['peanut'], budget: 500, address: null } },
  { email: 'jain@demo.twiggy.example', name: 'Demo Jain', profile: { city: 'Mumbai', diet: 'jain', allergens: [], budget: 500, address: null } },
  { email: 'all@demo.twiggy.example', name: 'Demo everything, small budget', profile: { city: 'Hyderabad', diet: 'nonveg', allergens: [], budget: 200, address: null } },
];

async function send(path: string, method: string, body: object, cookie = ''): Promise<Response> {
  for (;;) {
    const answer = await fetch(url + path, { method, headers: { 'content-type': 'application/json', origin: url, cookie }, body: JSON.stringify(body) });
    if (answer.status !== 429) return answer;
    // The login limiter counts these tries like those of anybody else.
    await new Promise((done) => setTimeout(done, (Number(answer.headers.get('x-retry-after')) || 10) * 1000));
  }
}

for (const { email, name, profile } of ACCOUNTS) {
  const made = await send('/api/auth/sign-up/email', 'POST', { email, name, password });
  const login = made.ok ? made : await send('/api/auth/sign-in/email', 'POST', { email, password });
  if (!login.ok) throw new Error(`${email}: sign-up ${made.status}, log-in ${login.status}. Does it exist with another password?`);
  const cookie = login.headers.getSetCookie().map((part) => part.split(';')[0]).join('; ');
  const saved = await send('/api/profile', 'PUT', profile, cookie);
  if (!saved.ok) throw new Error(`${email}: the profile was not saved, ${saved.status}`);
  console.log(`${email}: ${made.ok ? 'made' : 'was there, rules put back'}. ${JSON.stringify((await saved.json() as { profile: object }).profile)}`);
}
