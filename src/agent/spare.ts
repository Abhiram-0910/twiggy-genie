import type { LanguageModelV4, LanguageModelV4CallOptions, LanguageModelV4Prompt, LanguageModelV4StreamPart } from '@ai-sdk/provider';
import type { Brain } from './models';

type Part = LanguageModelV4StreamPart;
/** A model that has not begun to answer by then counts as failed. */
const FIRST_ANSWER_MS = 15_000;
const UNKNOWN = { inputTokens: { total: undefined, noCache: undefined, cacheRead: undefined, cacheWrite: undefined }, outputTokens: { total: undefined, text: undefined, reasoning: undefined } };

/** What may stand in a log: the kind of fault. The text of a provider can hold parts of the request. */
export function faultOf(error: unknown): string {
  if (error instanceof Error && 'statusCode' in error && typeof error.statusCode === 'number'
    && Number.isInteger(error.statusCode) && error.statusCode >= 400 && error.statusCode <= 599) {
    return `HTTP ${error.statusCode}`;
  }
  return error instanceof DOMException && error.name === 'TimeoutError' ? 'timeout' : 'provider error';
}

/** The main model answers. When it fails, before its first word or in the middle, the spare takes the rest of this message. */
export function withSpare(main: LanguageModelV4, spare: LanguageModelV4): Brain {
  let current = main;
  const model: LanguageModelV4 = {
    specificationVersion: 'v4', provider: 'genie', modelId: main.modelId, supportedUrls: {},
    doGenerate: () => Promise.reject(new Error('Genie only streams')),
    async doStream(options) {
      const takeOver = (error: unknown) => {
        if (options.abortSignal?.aborted) throw error;
        console.error(`${main.modelId} failed, ${spare.modelId} takes over:`, faultOf(error));
        current = spare;
      };
      const askSpare = () => openStream(spare, { ...options, prompt: signToolCalls(options.prompt) });
      if (current === spare) return { stream: await askSpare() };
      try {
        return { stream: toStream(rescued(await openStream(main, options), takeOver, askSpare)) };
      } catch (error) {
        takeOver(error);
        return { stream: await askSpare() };
      }
    },
  };
  return { model, used: () => current.modelId };
}

const toStream = (parts: AsyncGenerator<Part>) => new ReadableStream<Part>({
  async pull(controller) {
    const { done, value } = await parts.next();
    if (done) controller.close();
    else controller.enqueue(value);
  },
  cancel: async () => { await parts.return(undefined); },
});

const read = (reader: ReadableStreamDefaultReader<Part>) => (
  reader.read().catch((error: unknown) => ({ done: false as const, value: { type: 'error' as const, error } }))
);

/** Passes a step on. If it breaks after a tool call, the step ends there and the next one is the spare's; else the spare finishes it. */
async function* rescued(stream: ReadableStream<Part>, takeOver: (error: unknown) => void, askSpare: () => Promise<ReadableStream<Part>>): AsyncGenerator<Part> {
  const reader = stream.getReader();
  const open = new Map<string, 'text-end' | 'reasoning-end'>();
  let calledTool = false;
  try {
    for (;;) {
      const { done, value } = await read(reader);
      if (done) return;
      if (value.type === 'error') {
        takeOver(value.error);
        break;
      }
      if (value.type === 'text-start') open.set(value.id, 'text-end');
      else if (value.type === 'reasoning-start') open.set(value.id, 'reasoning-end');
      else if (value.type === 'text-end' || value.type === 'reasoning-end') open.delete(value.id);
      else if (value.type === 'tool-call') calledTool = true;
      yield value;
    }
  } finally {
    void reader.cancel().catch(() => undefined);
  }
  for (const [id, type] of open) yield { type, id };
  if (calledTool) {
    yield { type: 'finish', finishReason: { unified: 'tool-calls', raw: undefined }, usage: UNKNOWN };
    return;
  }
  const rest = (await askSpare()).getReader();
  for (let next = await rest.read(); !next.done; next = await rest.read()) {
    if (next.value.type !== 'stream-start') yield next.value;
  }
}

/** Waits for the first real part, because an error can also come inside a stream that has already begun. */
async function openStream(model: LanguageModelV4, options: LanguageModelV4CallOptions): Promise<ReadableStream<Part>> {
  const slow = new AbortController();
  const timer = setTimeout(() => slow.abort(new DOMException(`no answer within ${FIRST_ANSWER_MS / 1000} seconds`, 'TimeoutError')), FIRST_ANSWER_MS);
  try {
    const abortSignal = options.abortSignal ? AbortSignal.any([options.abortSignal, slow.signal]) : slow.signal;
    const reader = (await model.doStream({ ...options, abortSignal })).stream.getReader();
    const first: Part[] = [];
    for (;;) {
      const { done, value } = await reader.read();
      if (done) throw new Error('empty answer');
      if (value.type === 'error') throw value.error;
      first.push(value);
      if (value.type !== 'stream-start' && value.type !== 'response-metadata' && value.type !== 'ping' && value.type !== 'raw') break;
    }
    return new ReadableStream<Part>({
      start: (controller) => first.forEach((part) => controller.enqueue(part)),
      async pull(controller) {
        const { done, value } = await reader.read();
        if (done) controller.close();
        else controller.enqueue(value);
      },
      cancel: (reason) => reader.cancel(reason),
    });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Gemini 3 refuses tool calls without its own signature. For calls that another model made, Google documents this word:
 * https://ai.google.dev/gemini-api/docs/generate-content/thought-signatures (FAQ 1)
 */
function signToolCalls(prompt: LanguageModelV4Prompt): LanguageModelV4Prompt {
  return prompt.map((message) => message.role !== 'assistant' ? message : {
    ...message,
    content: message.content.map((part) => (part.type !== 'tool-call' || part.providerOptions?.google?.thoughtSignature ? part : {
      ...part, providerOptions: { ...part.providerOptions, google: { thoughtSignature: 'skip_thought_signature_validator' } },
    })),
  });
}
