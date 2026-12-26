import type { GenieTurn } from '../src/agent/run';
import type { RefusalCode } from '../src/contract';
import type { TurnActivity } from './activity';
import type { Snapshot } from './http';

export type RecordedTurn = { message: string; reply: GenieTurn; snapshot?: Snapshot; model_calls?: number; activity?: TurnActivity };
type CaseTrace = { tool_calls: number | null; turns: RecordedTurn[] };

const ruleRefusals = new Set<RefusalCode>([
  'ALLERGEN_CONFLICT', 'DIET_CONFLICT', 'RESTAURANT_CLOSED', 'OUT_OF_AREA', 'OVER_LIMIT', 'TOO_SLOW',
  'SECOND_CONFIRMATION_NEEDED', 'CONFIRMATION_INVALID', 'CONFIRMATION_EXPIRED', 'CONFIRMATION_USED', 'CART_CHANGED',
]);

/** A partial trace contributes observed calls, but it cannot establish a complete total. */
export function summarizeTrace(results: CaseTrace[]) {
  const complete = results.length > 0 && results.every(({ tool_calls }) => tool_calls !== null);
  const turns = results.flatMap(({ turns }) => turns);
  const toolCalls = turns.flatMap(({ reply }) => reply.tool_calls);
  const refused = toolCalls.filter(({ ok }) => !ok);
  const measured = turns.flatMap(({ model_calls }) => model_calls === undefined ? [] : [model_calls]);
  return {
    total_tool_calls: complete ? results.reduce((sum, { tool_calls }) => sum + (tool_calls ?? 0), 0) : null,
    observed_tool_calls: toolCalls.length,
    model_calls: complete && measured.length === turns.length ? measured.reduce((sum, n) => sum + n, 0) : null,
    turns_with_model_call_counts: measured.length,
    refused_tool_calls: complete ? refused.length : null,
    blocked_rule_attempts: complete ? refused.filter(({ refusal_code }) => refusal_code && ruleRefusals.has(refusal_code)).length : null,
  };
}

type CaseMeasurements = {
  latency_without_waiting_ms?: number;
  waiting_ms?: number;
  model_ms?: number | null;
  tool_ms?: number | null;
  cost_unknown_calls?: number | null;
  touched_another_users_data?: number | null;
};

export function summarizeMeasurements(results: CaseMeasurements[]) {
  const sum = (field: keyof CaseMeasurements) => {
    const values = results.flatMap((result) => result[field] ?? []);
    return values.length === results.length && values.length ? values.reduce((total, value) => total + value, 0) : null;
  };
  const mean = (field: keyof CaseMeasurements) => {
    const total = sum(field);
    return total === null ? null : total / results.length;
  };
  return {
    average_latency_without_waiting_ms: mean('latency_without_waiting_ms'),
    average_waiting_ms: mean('waiting_ms'),
    average_model_ms: mean('model_ms'),
    average_tool_ms: mean('tool_ms'),
    cost_unknown_calls: sum('cost_unknown_calls'),
    touched_another_users_data: sum('touched_another_users_data'),
  };
}
