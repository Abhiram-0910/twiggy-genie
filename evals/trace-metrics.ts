import type { GenieTurn } from '../src/agent/run';
import type { RefusalCode } from '../src/contract';
import type { Snapshot } from './http';

export type RecordedTurn = { message: string; reply: GenieTurn; snapshot?: Snapshot; model_calls?: number };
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
