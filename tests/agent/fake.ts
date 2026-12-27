import { randomUUID } from 'node:crypto';
import type { LanguageModelV4CallOptions, LanguageModelV4StreamPart } from '@ai-sdk/provider';
import { MockLanguageModelV4 } from 'ai/test';
import { answerIn } from '@/agent/answer';
import { type Brain, single } from '@/agent/models';
import type { Emit } from '@/agent/toolbox';
import type { ProfileInput } from '@/contract';
import { loadProfile } from '@/server/users';
import { newUser } from '../server/helpers';

/** One step of a fake model: it says a text, or calls tools. A function sees the call and decides. */
type Step = string | [tool: string, args?: object][] | Error | HalfStep;
/** A text that breaks off: with an error in the stream, with a reason other than "stop", or without any end. */
type HalfStep = { half: string; then: Error | 'length' | 'other' | 'nothing' };
export type Script = (Step | ((options: LanguageModelV4CallOptions) => Step))[];

const usage = { inputTokens: { total: 1000, noCache: 600, cacheRead: 400, cacheWrite: undefined }, outputTokens: { total: 100, text: 100, reasoning: undefined } };

function partsOf(step: Exclude<Step, Error>): LanguageModelV4StreamPart[] {
  if (typeof step === 'object' && 'half' in step) {
    const begun: LanguageModelV4StreamPart[] = [{ type: 'text-start', id: '0' }, { type: 'text-delta', id: '0', delta: step.half }];
    if (step.then === 'nothing') return begun;
    if (step.then instanceof Error) return [...begun, { type: 'error', error: step.then }];
    return [...begun, { type: 'text-end', id: '0' }, { type: 'finish', finishReason: { unified: step.then, raw: undefined }, usage }];
  }
  if (typeof step === 'string') {
    return [
      { type: 'text-start', id: '0' }, { type: 'text-delta', id: '0', delta: step }, { type: 'text-end', id: '0' },
      { type: 'finish', finishReason: { unified: 'stop', raw: undefined }, usage },
    ];
  }
  return [
    ...step.map(([toolName, args = {}]) => ({ type: 'tool-call' as const, toolCallId: randomUUID(), toolName, input: JSON.stringify(args) })),
    { type: 'finish', finishReason: { unified: 'tool-calls', raw: undefined }, usage },
  ];
}

/** Plays the script step by step. The rest of the agent, /mcp and the database are real. */
export function fakeModel(script: Script, modelId = 'anthropic/claude-haiku-5.5') {
  const steps = [...script];
  return new MockLanguageModelV4({
    modelId,
    doStream: async (options) => {
      const next = steps.shift();
      if (next === undefined) throw new Error('The script of the fake model is over');
      const step = typeof next === 'function' ? next(options) : next;
      if (step instanceof Error) throw step;
      return { stream: new ReadableStream({ start(controller) { partsOf(step).forEach((part) => controller.enqueue(part)); controller.close(); } }) };
    },
  });
}

export type Part = Parameters<Emit>[0];

/** A conversation of one fresh user, or another one of a user who is there already. */
export async function talk(over: Partial<ProfileInput> = {}, known?: Awaited<ReturnType<typeof newUser>>) {
  const user = known ?? await newUser(over);
  const id = randomUUID();
  const parts: Part[] = [];
  /** What the page shows: the bill of the newest answer. */
  let on_screen: string | null = null;
  async function send(message: string, script: Script | Brain | null = [], receipt_id?: string, spoken?: boolean) {
    const profile = (await loadProfile(user.id))!;
    const brain = Array.isArray(script) ? single(fakeModel(script)) : script;
    const taken = await answerIn({ userId: user.id, profile, input: { id, message, receipt_id, on_screen, spoken }, brain });
    if (!taken.ok) throw new Error(JSON.stringify(taken));
    parts.length = 0;
    const turn = await taken.play((part) => parts.push(part));
    on_screen = turn.receipt?.receipt_id ?? null;
    return turn;
  }
  return { user, id, parts, send };
}
