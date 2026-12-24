const UUID = '[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}';
/** Addresses that only our own tests sign up with. Their domains are reserved and have no mailbox, and the first part is made by a machine. */
const MARKS: [mark: string, RegExp][] = [
  ['account checks over HTTP, <uuid>@example.invalid', new RegExp(`^${UUID}@example\\.invalid$`)],
  ['browser tests, <journey|guest|left|w8>-<time>@example.com', /^(?:journey|guest|left|w8)-\d{13}@example\.com$/],
  ['live test of 24 December, named in log/antigravity.md, test-live-39-<a|b>@example.com', /^test-live-39-[ab]@example\.com$/],
];
export type Kind = { kind: 'test'; mark: string } | { kind: 'unsure' | 'demo' | 'person' };

/** A user of the token endpoint is never a sure one: our tests, the contest and every guest of the web page come in through it. */
export function kindOfUser(email: string): Kind {
  const mark = MARKS.find(([, pattern]) => pattern.test(email))?.[0];
  if (mark) return { kind: 'test', mark };
  if (email.endsWith('@eval.invalid')) return { kind: 'unsure' };
  return { kind: email.endsWith('@demo.twiggy.example') ? 'demo' : 'person' };
}
