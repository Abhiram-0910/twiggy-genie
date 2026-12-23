import type { refuse, Result } from '@/contract';

// Symbols keep protocol guidance out of the same refusal when it is sent to a browser.
const TOOL_HINT = Symbol('tool hint');

export function withToolHint(result: ReturnType<typeof refuse>, hint: string) {
  return { ...result, [TOOL_HINT]: hint };
}

export function forTool(result: Result<object>): Result<object> {
  if (result.ok || !(TOOL_HINT in result) || typeof result[TOOL_HINT] !== 'string') return result;
  return { ok: false, refusal: { ...result.refusal, message: `${result.refusal.message} ${result[TOOL_HINT]}` } };
}
