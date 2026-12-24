import { inArray, sql } from 'drizzle-orm';
import { db } from '@/db/client';
import { apiToken, chat, order, user } from '@/db/schema';
import { kindOfUser } from './test-users-marks';

// npm run testusers: counts the users in the database of DATABASE_URL and changes nothing. No address of a person is printed.
// npm run testusers -- --delete --yes: deletes the users with a clear mark of our tests, with all that belongs to them. Never one of the others.
const [remove, sure] = ['--delete', '--yes'].map((flag) => process.argv.includes(flag));
const time = (date: Date) => date.toISOString().slice(0, 16).replace('T', ' ');
const tally = (keys: string[]) => [...keys.reduce((sum, key) => sum.set(key, (sum.get(key) ?? 0) + 1), new Map<string, number>())].sort((a, b) => b[1] - a[1]);

const users = (await db.select({ id: user.id, email: user.email, made: user.createdAt }).from(user)).map((row) => ({ ...row, ...kindOfUser(row.email) }));
const of = (kind: string) => users.filter((row) => row.kind === kind);
const tests = users.flatMap((row) => (row.kind === 'test' ? [row] : []));
console.log(`${users.length} users in the database.\n\nMade by our tests, by a clear mark: ${tests.length}`);
for (const [mark, many] of tally(tests.map(({ mark }) => mark))) console.log(`  ${many}  ${mark}`);

const unsure = of('unsure');
console.log(`\nNot sure: ${unsure.length} without a password. Our tests, the contest and the guests of the web page all look like this.`);
if (unsure.length) {
  const [tokens, ordered, talked] = await Promise.all([
    db.select({ user_id: apiToken.user_id, from: apiToken.made_from }).from(apiToken),
    db.selectDistinct({ id: order.user_id }).from(order), db.selectDistinct({ id: chat.user_id }).from(chat),
  ]);
  const from = new Map(tokens.map((row) => [row.user_id, row.from]));
  const [orders, chats] = [ordered, talked].map((rows) => new Set(rows.map(({ id }) => id)));
  // One network that made hundreds of them is a test run. The hash says which users belong together, not whose network it is.
  for (const [network, many] of tally(unsure.map(({ id }) => from.get(id)?.slice(0, 8) ?? 'no token left'))) {
    const group = unsure.filter(({ id }) => (from.get(id)?.slice(0, 8) ?? 'no token left') === network);
    const days = group.map(({ made }) => made).sort((a, b) => Number(a) - Number(b));
    console.log(`  ${many}  network ${network}, ${time(days[0]!)} to ${time(days.at(-1)!)} UTC, ${group.filter(({ id }) => orders!.has(id)).length} with an order, ${group.filter(({ id }) => chats!.has(id)).length} with a chat`);
  }
}
console.log(`\nKept in any case: ${of('demo').length} test logins of the README, ${of('person').length} with another address.`);

if (remove && sure && tests.length) {
  const gone = await db.delete(user).where(inArray(user.id, tests.map(({ id }) => id))).returning({ id: user.id });
  const [left] = (await db.select({ n: sql<number>`count(*)::int` }).from(user));
  console.log(`\nDeleted ${gone.length}. ${left!.n} users are left.`);
} else console.log(remove && !sure ? '\nNothing was deleted: add --yes as well.' : '\nNothing was deleted.');
process.exit(0);
