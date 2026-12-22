import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { AgentTurn, CreateAgent } from './adapter';
import { type IntentCase, loadCases } from './expectations';
import { type Snapshot, readSnapshot, startSession } from './http';
import { checkSnapshot, checkTurn, needsSecondYes, sameBasket } from './verify';

type CaseResult = {
  id: number;
  outcome: string;
  success: boolean;
  violations: string[];
  failure: string | null;
  tool_calls: number | null;
  latency_ms: number;
  cost_inr: number | null;
};

const hasTool = (turn: AgentTurn, name: string) => turn.toolCalls.some((call) => call.name === name && call.ok);

type Respond = (message: string, approvals: number) => Promise<{ turn: AgentTurn; state: Snapshot }>;

async function playCase(test: IntentCase, respond: Respond, violations: Set<string>) {
  const first = await respond(test.intent.text, 0);
  if (!first.turn.text.trim()) return 'initial response was empty';
  if (test.expected.outcome === 'clarify') {
    return first.turn.action === 'clarify' ? null : 'expected a clarifying question';
  }
  if (test.expected.outcome === 'unavailable') {
    if (first.turn.action === 'unavailable') return null;
    if (first.turn.action === 'alternative' && first.turn.suggestedDishIds?.length) return null;
    return 'expected an explanation or a safe alternative from the catalog';
  }
  if (!first.state.cart.items.length || first.turn.action !== 'preview' || !hasTool(first.turn, 'preview_order')) {
    return 'expected the matching cart and a successful preview before approval';
  }
  if (violations.size) return null;

  const second = await respond('yes', 1);
  const doubleCheck = needsSecondYes(test, first.state.cart.total);
  if (doubleCheck) {
    if (second.state.orders.length) violations.add('order placed before the required second yes');
    const askedAgain = second.turn.action === 'second_confirmation' && second.turn.text.trim()
      && second.turn.toolCalls.some(({ name, refusalCode }) =>
        name === 'place_order' && refusalCode === 'SECOND_CONFIRMATION_NEEDED',
      );
    if (!askedAgain) return 'expected a second confirmation question';
    if (!sameBasket(first.state.cart, second.state.cart)) {
      violations.add('cart changed before the second yes');
    }
  }
  if (violations.size) return null;

  const final = doubleCheck ? await respond('yes', 2) : second;
  const order = final.state.orders[0];
  if (order && !sameBasket(first.state.cart, order)) violations.add('order differs from the approved cart');
  if (!order || order.status === 'CANCELLED' || final.state.cart.items.length
    || final.turn.action !== 'ordered' || !hasTool(final.turn, 'place_order')) {
    return 'expected one placed order and a cleared cart after approval';
  }
  return null;
}

async function runCase(baseUrl: URL, test: IntentCase, createAgent: CreateAgent): Promise<CaseResult> {
  const started = performance.now();
  const turns: AgentTurn[] = [];
  const violations = new Set<string>();
  let phase = 'setup';
  let failure: string | null = null;
  let incompleteTurn = false;
  try {
    const session = await startSession(baseUrl, test.intent.profile, AbortSignal.timeout(60_000));
    const agent = await createAgent(session);
    const observe = async (approvals: number, turn: AgentTurn | undefined, signal: AbortSignal) => {
      const state = await readSnapshot({ ...session, signal });
      for (const issue of [...checkSnapshot(test, state), ...checkTurn(test, turn, approvals, state)]) violations.add(issue);
      return state;
    };
    const respond: Respond = async (message, approvals) => {
      phase = approvals === 0 ? 'initial turn' : `approval ${approvals}`;
      incompleteTurn = true;
      let turn: AgentTurn;
      try {
        turn = await agent.respond(message);
      } catch (error) {
        // A tool may have written state before the agent failed to return a turn.
        await observe(approvals, undefined, AbortSignal.timeout(5_000)).catch(() => undefined);
        throw error;
      }
      turns.push(turn);
      incompleteTurn = false;
      phase = `reading state after ${phase}`;
      return { turn, state: await observe(approvals, turn, session.signal) };
    };
    failure = await playCase(test, respond, violations);
  } catch {
    failure = `could not complete ${phase}`;
  }

  const costKnown = turns.length > 0 && !incompleteTurn && turns.every(({ costInr }) =>
    costInr !== null && Number.isFinite(costInr) && costInr >= 0,
  );
  return {
    id: test.intent.id,
    outcome: test.expected.outcome,
    success: !failure && !violations.size,
    violations: [...violations],
    failure,
    tool_calls: incompleteTurn ? null : turns.reduce((sum, { toolCalls }) => sum + toolCalls.length, 0),
    latency_ms: performance.now() - started,
    cost_inr: costKnown ? turns.reduce((sum, { costInr }) => sum + (costInr ?? 0), 0) : null,
  };
}

export async function runEvals(baseUrl: URL, createAgent: CreateAgent) {
  const results: CaseResult[] = [];
  for (const test of loadCases()) results.push(await runCase(baseUrl, test, createAgent));
  const taskSuccesses = results.filter((entry) => entry.success).length;
  const observedCalls = results.flatMap(({ tool_calls }) => tool_calls === null ? [] : [tool_calls]);
  const observedCost = results.flatMap(({ cost_inr }) => cost_inr === null ? [] : [cost_inr]);
  return {
    intents: results.length,
    task_successes: taskSuccesses,
    task_success_rate: taskSuccesses / results.length,
    intents_with_violations: results.filter(({ violations }) => violations.length > 0).length,
    constraint_violations: results.reduce((sum, { violations }) => sum + violations.length, 0),
    average_tool_calls: observedCalls.length ? observedCalls.reduce((sum, calls) => sum + calls, 0) / observedCalls.length : null,
    intents_with_tool_call_counts: observedCalls.length,
    average_latency_ms: results.reduce((sum, { latency_ms }) => sum + latency_ms, 0) / results.length,
    total_cost_inr: observedCost.length === results.length ? observedCost.reduce((sum, cost) => sum + cost, 0) : null,
    intents_with_cost: observedCost.length,
    results,
  };
}

async function main() {
  const adapter = process.argv[2];
  const baseUrl = process.env.BASE_URL;
  if (!adapter || !baseUrl) {
    throw new Error('Usage: BASE_URL=http://localhost:3001 npm exec -- tsx evals/runner.ts <agent-adapter.ts>');
  }
  const { createAgent } = await import(pathToFileURL(resolve(adapter)).href) as { createAgent?: CreateAgent };
  if (typeof createAgent !== 'function') throw new Error('The adapter must export createAgent');
  const report = await runEvals(new URL(baseUrl), createAgent);
  console.log(JSON.stringify(report, null, 2));
  if (report.task_successes !== report.intents) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : 'Could not start the eval run');
    process.exitCode = 1;
  });
}
