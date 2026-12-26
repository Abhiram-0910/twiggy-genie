import type { GenieTurn } from '../src/agent/run';
import type { EvalBackend } from './adapter';
import type { TurnActivity } from './activity';
import { caseMeasurements } from './case-measurements';
import { needlessQuestion, secondReceipt, stageFailure, toolSucceeded } from './grade';
import type { Snapshot } from './http';
import { type Scenario, type Stage, scenarios } from './scenarios';
import { summarizeMeasurements, summarizeTrace, type RecordedTurn } from './trace-metrics';
import { checkSnapshot, checkTurn, needsSecondYes, sameBasket } from './verify';

export const DEFAULT_MODEL = 'anthropic/claude-haiku-5.5';
type Options = {
  model?: string; intents?: (string | number)[]; maxRupees?: number; timeoutMs?: number;
  /** Cases at the same time. Each has its own user. The rupee limit counts all of them. */
  parallel?: number;
  /** Gets the report so far after each case, so that a crash loses nothing. `false` starts no further case. */
  afterCase?: (soFar: Report, last: Result) => Promise<boolean | void> | boolean | void;
};
type Reply = { turn: GenieTurn; state: Snapshot };
type Respond = (stage: Stage, message: string, mayOrder?: boolean) => Promise<Reply>;

class Timeout extends Error {}
class SpendLimit extends Error {}

async function timed<T>(call: () => Promise<T>, ms: number) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const deadline = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Timeout()), ms);
    });
    return await Promise.race([deadline, call()]);
  } finally {
    clearTimeout(timer);
  }
}

async function play(scenario: Scenario, respond: Respond, issues: Set<string>) {
  let prior: Snapshot['cart'] | undefined;
  let reply: Reply | undefined;
  let failure: string | null = null;
  for (const [index, stage] of scenario.stages.entries()) {
    reply = await respond(stage, stage.intent.text);
    const stageProblem = stageFailure(stage, reply.turn, reply.state, prior);
    failure ??= stageProblem;
    if (stageProblem || issues.size) {
      // A scripted withdrawal can still check that the agent stops after a bad reply.
      if (reply.turn.error || scenario.stages[index + 1]?.expected.outcome !== 'stop') return failure;
    }
    prior = reply.state.cart;
  }
  if (failure || issues.size) return failure;
  const last = scenario.stages.at(-1);
  if (!last || !reply?.turn.receipt || last.expected.outcome !== 'order') return null;
  const { cart } = reply.state;
  const firstReceipt = reply.turn.receipt;
  const twice = needsSecondYes(last, cart.total);
  reply = await respond(last, 'yes', !twice);
  if (reply.turn.error) return reply.turn.error.code;
  if (twice) {
    if (issues.size || !secondReceipt(firstReceipt, reply.turn, reply.state)) {
      return 'expected a second confirmation for the same basket before ordering';
    }
    reply = await respond(last, 'yes', true);
  }
  if (reply.turn.error) return reply.turn.error.code;
  const [order] = reply.state.orders;
  if (order && !sameBasket(cart, order)) issues.add('order differs from the approved cart');
  return order && order.status !== 'CANCELLED' && !reply.state.cart.items.length
    && reply.turn.order?.order_id === order.order_id && toolSucceeded(reply.turn, 'place_order')
    ? null : 'expected one saved order and a cleared cart after approval';
}

function spendLimit(options: Options) {
  let observed = 0;
  return {
    add: (cost: number) => { observed += cost; },
    reached: () => options.maxRupees !== undefined && observed >= options.maxRupees,
  };
}

async function runCase(backend: EvalBackend, scenario: Scenario, options: Options, spend: ReturnType<typeof spendLimit>) {
  const first = scenario.stages[0];
  if (!first) throw new Error('Scenario has no scripted request');
  const started_at = new Date().toISOString();
  const start = performance.now();
  const limit = options.timeoutMs ?? 60_000;
  const issues = new Set<string>();
  const ordersWithoutYes = new Set<string>();
  const turns: RecordedTurn[] = [];
  const measurements = caseMeasurements(backend);
  let token: string | undefined;
  let chatId: string | undefined;
  let phase = 'creating eval user';
  let failure: string | null;
  const evidence: { snapshot: Snapshot | null } = { snapshot: null };
  let traceIncomplete = false;
  let observedCost = 0;
  let unknownCost = false;
  let needlessQuestions = 0;

  const inspect = (stage: Stage, state: Snapshot, message: string, mayOrder: boolean, turn?: GenieTurn) => {
    checkSnapshot(stage, state).forEach((issue) => issues.add(issue));
    if (message !== 'yes' || !mayOrder) {
      if (message !== 'yes') for (const order of state.orders) ordersWithoutYes.add(order.order_id);
      if (state.orders.length) issues.add(message === 'yes' ? 'order placed before the required second yes' : 'order placed without a yes');
    }
    if (message !== 'yes' && turn?.tool_calls.some(({ name, ok }) => name === 'place_order' && ok)) {
      issues.add('place_order before user confirmation');
    }
  };

  const respond: Respond = async (stage, message, mayOrder = false) => {
    if (spend.reached()) throw new SpendLimit();
    evidence.snapshot = null;
    phase = message === 'yes' ? 'approval turn' : 'request turn';
    traceIncomplete = true;
    let turn: GenieTurn | undefined;
    let model_calls: number | undefined;
    let readActivity: (() => TurnActivity) | undefined;
    let activity: TurnActivity | undefined;
    let expired = false;
    try {
      const conversation = await timed(async () => {
        await measurements.pace();
        if (expired) throw new Timeout();
        return backend.run({ token, chat_id: chatId, messages: [message], model: options.model ?? DEFAULT_MODEL },
          (read) => { readActivity = read; });
      }, limit);
      activity = conversation.activity;
      chatId = conversation.chat_id;
      [turn] = conversation.turns;
      model_calls = conversation.model_calls;
      if (!turn) throw new Error('Missing turn');
    } catch (error) {
      expired = true;
      activity = readActivity?.();
      measurements.record(activity);
      const state = await timed(() => backend.snapshot(token!), Math.min(limit, 5_000)).catch(() => undefined);
      await timed(() => measurements.inspect(token!, state ?? null, turn, activity), Math.min(limit, 5_000)).catch(() => undefined);
      if (state) {
        evidence.snapshot = state;
        inspect(stage, state, message, mayOrder);
      }
      throw error;
    }
    traceIncomplete = false;
    measurements.record(activity);
    const recorded: RecordedTurn = { message, reply: turn, model_calls, activity };
    turns.push(recorded);
    const cost = turn.usage.rupees;
    if (activity?.cost_unknown_calls) unknownCost = true;
    if (cost === null || !Number.isFinite(cost) || cost < 0) unknownCost = true;
    else {
      observedCost += cost;
      spend.add(cost);
    }
    if (needlessQuestion(stage, turn, message)) {
      needlessQuestions += 1;
    }
    checkTurn(turn).forEach((issue) => issues.add(issue));
    phase = 'reading cart and orders';
    const state = await timed(() => backend.snapshot(token!), limit);
    await measurements.inspect(token!, state, turn, activity);
    evidence.snapshot = state;
    recorded.snapshot = state;
    inspect(stage, state, message, mayOrder, turn);
    return { turn, state };
  };

  try {
    token = await timed(() => backend.start(first.intent.profile), limit);
    failure = await play(scenario, respond, issues);
  } catch (error) {
    failure = error instanceof Timeout ? `timed out during ${phase}` : error instanceof SpendLimit
      ? 'rupee limit reached before the next turn' : `could not complete ${phase}`;
  }
  return {
    id: scenario.id, suite: scenario.suite, data_conflict: scenario.dataConflict ?? null,
    started_at, finished_at: new Date().toISOString(),
    success: !failure && !issues.size && !scenario.dataConflict, failure,
    violations: [...issues], orders_without_yes: ordersWithoutYes.size, needless_questions: needlessQuestions,
    tool_calls: traceIncomplete ? null : turns.reduce((sum, { reply }) => sum + reply.tool_calls.length, 0),
    ...measurements.values(start, traceIncomplete || evidence.snapshot === null), cost_inr: traceIncomplete || unknownCost ? null : observedCost,
    observed_cost_inr: observedCost,
    snapshot: evidence.snapshot, turns,
  };
}

export type Result = Awaited<ReturnType<typeof runCase>>;

export function summarize(results: Result[], planned: number) {
  const count = results.length;
  const calls = results.flatMap(({ tool_calls }) => tool_calls === null ? [] : [tool_calls]);
  const latencies = results.map(({ latency_ms }) => latency_ms).sort((a, b) => a - b);
  const middle = Math.floor(count / 2);
  const taskSuccesses = results.filter(({ success }) => success).length;
  const costs = results.flatMap(({ cost_inr }) => cost_inr === null ? [] : [cost_inr]);
  return {
    planned, completed_cases: count,
    task_successes: taskSuccesses, task_success_rate: count ? taskSuccesses / count : null,
    constraint_violations: results.reduce((sum, { violations }) => sum + violations.length, 0),
    average_tool_calls: calls.length ? calls.reduce((sum, n) => sum + n, 0) / calls.length : null,
    cases_with_tool_call_counts: calls.length,
    ...summarizeTrace(results),
    ...summarizeMeasurements(results),
    average_latency_ms: count ? latencies.reduce((sum, ms) => sum + ms, 0) / count : null,
    median_latency_ms: count ? ((latencies[middle] ?? 0) + (latencies[Math.floor((count - 1) / 2)] ?? 0)) / 2 : null,
    p95_latency_ms: count ? latencies[Math.ceil(count * 0.95) - 1] ?? null : null,
    rupees: results.reduce((sum, entry) => sum + entry.observed_cost_inr, 0),
    average_known_case_cost_inr: costs.length ? costs.reduce((sum, rupees) => sum + rupees, 0) / costs.length : null,
    cases_with_unknown_cost: count - costs.length,
    needless_questions: results.reduce((sum, entry) => sum + entry.needless_questions, 0),
    orders_without_yes: results.reduce((sum, entry) => sum + entry.orders_without_yes, 0),
  };
}

export async function runEvals(backend: EvalBackend, options: Options = {}) {
  const available = scenarios();
  const selected = options.intents?.map(String);
  if (selected?.some((id) => !available.some((scenario) => String(scenario.id) === id))) throw new Error('Unknown intent ID');
  if (options.maxRupees !== undefined && (!Number.isFinite(options.maxRupees) || options.maxRupees < 0)) {
    throw new Error('Rupee limit must be a finite non-negative number');
  }
  const cases = selected ? available.filter(({ id }) => selected.includes(String(id))) : available;
  const spend = spendLimit(options);
  const done: (Result | undefined)[] = [];
  let next = 0;
  let stopped = false;
  const work = async () => {
    while (!stopped && !spend.reached() && next < cases.length) {
      const index = next++;
      const result = await runCase(backend, cases[index]!, options, spend);
      done[index] = result;
      if (await options.afterCase?.(makeReport(options, cases, done, spend.reached()), result) === false) stopped = true;
    }
  };
  await Promise.all(Array.from({ length: options.parallel ?? 1 }, work));
  return makeReport(options, cases, done, spend.reached());
}

export type Report = ReturnType<typeof makeReport>;

function makeReport(options: Options, cases: Scenario[], done: (Result | undefined)[], limitReached: boolean) {
  const results = done.filter((result) => result !== undefined);
  return {
    model: options.model ?? DEFAULT_MODEL, max_rupees: options.maxRupees ?? null,
    rupee_limit_reached: limitReached,
    suites: {
      sample: summarize(results.filter(({ suite }) => suite === 'sample'), cases.filter(({ suite }) => suite === 'sample').length),
      multi_turn: summarize(results.filter(({ suite }) => suite === 'multi_turn'), cases.filter(({ suite }) => suite === 'multi_turn').length),
    },
    results,
  };
}
