import { runGenie } from '../src/agent/run';
import { listOrders } from '../src/server/orders';
import { findToken } from '../src/server/tokens';

// npm run genie:chat -- "first message" "second message": a real conversation with the paid model, on the database in memory.
// BUDGET=0 gives the user no budget of his own; MAX_RUPEES stops it, also in the middle of an answer; MODEL takes another model.
const BRIEF = ["order something spicy under ₹300 that arrives in 30 minutes, no peanuts, I'm vegetarian", 'make it two', 'swap it for something less spicy', 'yes'];
const MAX_RUPEES = Number(process.env.MAX_RUPEES ?? 1.5);
const budget = Number(process.env.BUDGET ?? 500) || null;
const messages = process.argv.slice(2);

/** The dearest single step seen was about 0.1 rupees. */
const ONE_STEP = 0.1;

/** Only the amount: the answer also names the owner of the key. */
async function balance(): Promise<number> {
  const response = await real('https://api.aicredits.in/v1/credits', { headers: { authorization: `Bearer ${process.env.AICREDITS_API_KEY}` } });
  if (!response.ok) throw new Error(`The balance is not known: HTTP ${response.status}`);
  return (await response.json() as { data: { credits_inr: number } }).data.credits_inr;
}
const real = globalThis.fetch;

if (process.env.TWIGGY_DB !== 'pglite') throw new Error('Run it with TWIGGY_DB=pglite, never against the live database');
const before = await balance();
console.log(`Balance before: ₹${before.toFixed(4)}`);
globalThis.fetch = async (url, init) => {
  if (String(url).includes('aicredits') && before - await balance() + ONE_STEP > MAX_RUPEES) throw new Error(`MAX_RUPEES ${MAX_RUPEES} would be passed`);
  return real(url, init);
};
// The guest of the web page: no food rules of his own, 500 rupees.
let session: { token?: string; chat_id?: string } = {};
let rupees = 0;
for (const message of messages.length ? messages : BRIEF) {
  const who = session.token ? session : { profile: { city: 'Bengaluru' as const, diet: 'nonveg' as const, allergens: [], budget } };
  const { token, chat_id, turns } = await runGenie({ ...who, messages: [message], model: process.env.MODEL });
  session = { token, chat_id };
  const { text, outcome, tool_calls, question, receipt, order, error, usage } = turns[0]!;
  rupees += usage.rupees ?? 0;
  console.log(`\nUSER   ${message}`);
  for (const call of tool_calls) {
    console.log(`  tool ${call.name} ${JSON.stringify(call.args)}${call.added.length ? ` | added by code: ${call.added.join(', ')}` : ''} | ${call.ok ? 'ok' : call.refusal_code}`);
  }
  if (question) console.log(`  question (${question.kind}) ${question.question} ${JSON.stringify(question.options)}`);
  if (receipt) console.log(`  receipt ${receipt.receipt.items.map((item) => `${item.quantity} x ${item.name}, spice ${item.spice_level}`).join('; ')} | ₹${receipt.receipt.total} | ${receipt.receipt.delivery.eta_minutes} min | second question: ${receipt.receipt.second_question.needed}`);
  if (order) console.log(`  order ${order.order_id} ${order.status} ₹${order.total}`);
  if (error) console.log(`  error ${error.code}`);
  console.log(`GENIE  ${text}\n  [${outcome}] ${usage.input_tokens} in (${usage.cached_tokens} cached), ${usage.output_tokens} out, ₹${usage.rupees?.toFixed(4)}, ${usage.ms} ms`);
}
const user = await findToken(session.token!);
const orders = await listOrders(user!.userId);
console.log(`\nOrders in the database: ${orders.ok ? orders.orders.length : 'unknown'}. Cost by tokens: ₹${rupees.toFixed(4)}`);
const after = await balance();
console.log(`Balance after: ₹${after.toFixed(4)}, spent: ₹${(before - after).toFixed(4)}`);
process.exit(0);
