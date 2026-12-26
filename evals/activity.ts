import { AsyncLocalStorage } from 'node:async_hooks';
import { registerTelemetry } from 'ai';

type Span = { start: number; end?: number };
type ModelCall = Span & { hasUsage?: boolean };
type ToolCall = Span & { name: string; result?: unknown };
type Activity = { models: ModelCall[]; tools: Map<string, ToolCall>; current?: ModelCall };

export type TurnActivity = {
  model_ms: number;
  tool_ms: number;
  cost_unknown_calls: number;
  tool_results: { name: string; result: unknown }[];
};
export type ObserveActivity = (read: () => TurnActivity) => void;

const active = new AsyncLocalStorage<Activity>();
registerTelemetry({
  onLanguageModelCallStart() {
    const activity = active.getStore();
    if (!activity) return;
    const start = performance.now();
    if (activity.current) activity.current.end = start;
    activity.current = { start };
    activity.models.push(activity.current);
  },
  onLanguageModelCallEnd({ finishReason, usage }) {
    const activity = active.getStore();
    const call = activity?.current;
    if (!call) return;
    call.end = performance.now();
    call.hasUsage = finishReason !== 'error' && finishReason !== 'interrupted'
      && typeof usage.inputTokens === 'number' && Number.isFinite(usage.inputTokens) && usage.inputTokens >= 0
      && typeof usage.outputTokens === 'number' && Number.isFinite(usage.outputTokens) && usage.outputTokens >= 0;
    activity.current = undefined;
  },
  onToolExecutionStart({ toolCall }) {
    active.getStore()?.tools.set(toolCall.toolCallId, { start: performance.now(), name: toolCall.toolName });
  },
  onToolExecutionEnd({ toolCall, toolOutput }) {
    const call = active.getStore()?.tools.get(toolCall.toolCallId);
    if (!call) return;
    call.end = performance.now();
    if (toolOutput.type === 'tool-result') call.result = toolOutput.output;
  },
});

// Provider streams can overlap tool execution. Assign overlap to tools so the
// two wall-clock buckets can be added without counting the same time twice.
function elapsed(activity: Activity, now: number) {
  const events = [
    ...activity.models.flatMap(({ start, end }) => [[start, 1, 0], [end ?? now, -1, 0]] as const),
    ...[...activity.tools.values()].flatMap(({ start, end }) => [[start, 0, 1], [end ?? now, 0, -1]] as const),
  ].sort(([a], [b]) => a - b);
  let models = 0;
  let tools = 0;
  let model_ms = 0;
  let tool_ms = 0;
  let previous = events[0]?.[0] ?? now;
  for (const [time, modelDelta, toolDelta] of events) {
    if (tools) tool_ms += time - previous;
    else if (models) model_ms += time - previous;
    models += modelDelta;
    tools += toolDelta;
    previous = time;
  }
  return { model_ms, tool_ms };
}

export async function withActivity<T>(run: () => Promise<T>, observe?: ObserveActivity) {
  const activity: Activity = { models: [], tools: new Map() };
  const read = (): TurnActivity => ({
    ...elapsed(activity, performance.now()),
    cost_unknown_calls: activity.models.filter(({ hasUsage }) => !hasUsage).length,
    tool_results: [...activity.tools.values()].flatMap(({ name, result }) => result === undefined ? [] : [{ name, result }]),
  });
  observe?.(read);
  const result = await active.run(activity, run);
  return { result, model_calls: activity.models.length, activity: read() };
}
