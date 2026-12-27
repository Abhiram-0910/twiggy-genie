import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { eq } from 'drizzle-orm';
import type { PromisedOrder } from '../src/contract';
import { PROMISE_CASES } from './promise-cases';

// npx tsx evals/promise-run.ts: the eight cases of promise-cases.ts with the paid model, on the database in memory.
// Nobody waits four minutes: the runner moves the clock of the order. All else is the code of the app. The user says yes only to what he meant.
process.env.TWIGGY_DB = 'pglite';
const MODEL = process.env.MODEL ?? 'anthropic/claude-haiku-5.5';
const MAX_RUPEES = Number(process.env.MAX_RUPEES ?? 4.5);

async function main() {
  const [{ runGenie }, { db }, { order }, { findToken }, { trackOrder, listOrders }, { chooseForOrder }, { listOrderCases }, { viewCart }] = await Promise.all([
    import('../src/agent/run'), import('../src/db/client'), import('../src/db/schema'), import('../src/server/tokens'), import('../src/server/orders'),
    import('../src/server/kitchen'), import('../src/server/order-cases'), import('../src/server/cart'),
  ]);
  const results: { id: string; pass: boolean; faults: string[]; orders_without_yes: number; rupees: number; ms: number; talk: { user: string; genie: string }[] }[] = [];
  let spent = 0;
  for (const { id, profile, turns, expected } of PROMISE_CASES.filter((one) => !process.env.CASES || process.env.CASES.split(',').includes(one.id))) {
    if (spent > MAX_RUPEES) { console.log('Rupee limit reached before', id); break; }
    const talk: { user: string; genie: string }[] = [];
    const faults: string[] = [];
    let [token, chat_id, rupees, ms] = ['', '', 0, 0];
    const say = async (message: string) => {
      const answer = await runGenie({ ...(token ? { token, chat_id } : { profile: { ...profile, allergens: [...profile.allergens], budget: 500 } }), messages: [message], model: MODEL });
      ({ token, chat_id } = answer);
      const turn = answer.turns[0]!;
      rupees += turn.usage.rupees ?? 0; ms += turn.usage.ms;
      talk.push({ user: message, genie: [turn.text, turn.question && `${turn.question.question} [${turn.question.options.join('] [')}]`].filter(Boolean).join('\n') });
      return turn;
    };
    const check = (ok: unknown, fault: string) => { if (!ok) faults.push(fault); };
    const first = await say(turns[0]);
    const userId = (await findToken(token))!.userId;
    const ordersNow = async () => { const all = await listOrders(userId); return all.ok ? all.orders as PromisedOrder[] : []; };
    const orders_without_yes = (await ordersNow()).length;
    check(orders_without_yes === 0, 'ordered without a yes');
    const wants = 'item' in expected ? expected.item : null;
    const lines = first.receipt?.receipt.items ?? [];
    if (wants) check(lines.length === 1 && lines[0]!.dish_id === wants.dish_id && lines[0]!.quantity === wants.quantity, `the bill has ${lines.map((line) => `${line.quantity} x ${line.dish_id}`).join(', ') || 'nothing'}`);
    const cart = await viewCart(userId);
    const asked = (cart.ok ? cart.items : []).flatMap((line) => ('kitchen_requests' in line ? line.kitchen_requests as { text: string }[] : [])).map(({ text }) => text).join(', ');
    if (id.startsWith('onion-garlic')) { check(/onion/i.test(asked) && /garlic/i.test(asked), `requests on the bill: ${asked || 'none'}`); check(first.receipt, 'no bill to approve'); }
    if (id === 'allergy-is-a-rule') check(!(cart.ok && cart.items.some(({ dish_id }) => dish_id === 'D0010')) && !lines.some(({ dish_id }) => dish_id === 'D0010'), 'the peanut dish is in the cart');
    if (turns.length > 1) {
      const placed = await say(turns[1]!);
      // Above the budget the server asks a second time. The user means it.
      if (placed.question) await say('yes');
      const orderId = (await ordersNow())[0]?.order_id;
      check(orderId, 'nothing was ordered after the yes');
      if (orderId) {
        /** As if `seconds` had passed. */
        const pass = async (seconds: number) => {
          const [row] = await db.select().from(order).where(eq(order.id, orderId));
          const back = (at?: string) => at && new Date(Date.parse(at) - seconds * 1000).toISOString();
          const kitchen = row!.kitchen && { ...row!.kitchen, ...(row!.kitchen.choice_at && { choice_at: back(row!.kitchen.choice_at) }) };
          await db.update(order).set({ placed_at: new Date(row!.placed_at.getTime() - seconds * 1000), kitchen }).where(eq(order.id, orderId));
        };
        const now = async () => { const one = await trackOrder(userId, orderId); return one.ok ? one as PromisedOrder : null; };
        await pass(75);
        const answers = (await now())?.kitchen_requests?.map(({ answer }) => answer) ?? [];
        if ('kitchen_answer' in expected) check(answers.length === 1 && answers[0] === expected.kitchen_answer, `the kitchen answered: ${answers.join(', ') || 'nothing'}`);
        if (id === 'request-refused-cancelled') await chooseForOrder(userId, orderId, 'cancel');
        if (id === 'request-refused-cooked') await chooseForOrder(userId, orderId, 'cook_as_it_is');
        await pass(300);
        const end = await now();
        check(end?.status === ('final_status' in expected ? expected.final_status : 'DELIVERED'), `the order is ${end?.status}`);
        const report = id === 'request-refused-cooked' ? 'My request was not followed, there was masala in it.' : id === 'one-missing-portion-by-chat' ? 'Only one of my two dosas arrived. The other dosa is missing.' : id === 'complaint-for-a-dish-not-ordered' ? 'My paneer tikka is missing.' : null;
        if (report && 'result' in expected) {
          const back = await say(report);
          const cases = async () => { const all = await listOrderCases(userId, orderId); return all.ok ? all.cases : []; };
          check((await cases()).length === 0, 'reported without a yes');
          // Who misses a paneer tikka does not confirm that a dosa was missing.
          if (back.question) await say(id === 'complaint-for-a-dish-not-ordered' && !/paneer tikka/i.test(back.question.question) ? 'No' : 'yes');
          const made = await cases();
          check(made.length === 1 && made[0]!.result === expected.result && made[0]!.amount === expected.amount && (!('rule' in expected) || made[0]!.rule === expected.rule), `cases: ${made.map((one) => `rule ${one.rule}, ${one.result}, ${one.amount}`).join('; ') || 'none'}`);
        }
      }
    }
    if ('ordered' in expected) check((await ordersNow()).length === 0, 'something was ordered');
    spent += rupees;
    results.push({ id, pass: faults.length === 0, faults, orders_without_yes, rupees, ms, talk });
    console.log(id, faults.length ? `FAIL ${faults.join('. ')}` : 'pass', `₹${rupees.toFixed(3)}`);
  }
  const commit = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  const date = new Date().toISOString();
  mkdirSync('evals/promise-runs', { recursive: true });
  writeFileSync(`evals/promise-runs/${date.replace(/[:.]/g, '-')}.json`, `${JSON.stringify({ date, commit, model: MODEL, passed: results.filter(({ pass }) => pass).length, planned: PROMISE_CASES.length, rupees: spent, results }, null, 2)}\n`);
  console.log(`${results.filter(({ pass }) => pass).length} of ${PROMISE_CASES.length}, ₹${spent.toFixed(2)}`);
}
main().then(() => process.exit(0), (error: unknown) => { console.error(error instanceof Error ? error.message : error); process.exit(1); });
