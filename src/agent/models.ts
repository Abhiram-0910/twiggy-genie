import { createOpenAICompatible } from '@ai-sdk/openai-compatible';
import type { LanguageModelV4, LanguageModelV4CallOptions, LanguageModelV4Prompt, LanguageModelV4StreamPart, LanguageModelV4StreamResult } from '@ai-sdk/provider';

export const MAIN_MODEL = 'anthropic/claude-haiku-5.5';
export const SPARE_MODEL = 'gemini-3.5-flash-lite';
/** A model that has not begun to answer by then counts as failed. */
const FIRST_ANSWER_MS = 15_000;

/** The balance fell by 10% more than the listed price in all four runs measured on 23 Dec 2026. The docs name no reason. */
const BILLED = 1.1;
/** Listed rupees per million tokens at AICredits, read on 23 Dec 2026 (CONTEXT.md 4.7). No cached price known: the full one counts. */
const PRICES: Record<string, { input: number; cached: number; output: number }> = {
  'anthropic/claude-haiku-5.5': { input: 9.71, cached: 0.97, output: 48.56 },
  'openai/gpt-6-luna': { input: 9.7, cached: 9.7, output: 48.6 },
  'anthropic/claude-sonnet-5.5': { input: 194, cached: 194, output: 971 },
  // Free tier of Google.
  'gemini-3.5-flash-lite': { input: 0, cached: 0, output: 0 },
};

/** `input` counts all input tokens, also those read from the cache. */
export type Tokens = { input: number; cached: number; output: number };

export function costInRupees(model: string, { input, cached, output }: Tokens): number | null {
  const price = PRICES[model];
  return price ? (BILLED * ((input - cached) * price.input + cached * price.cached + output * price.output)) / 1_000_000 : null;
}

/** One model for a whole message. `used` names the one that answered last. */
export type Brain = { model: LanguageModelV4; used: () => string };

function paidModel(id: string): LanguageModelV4 | null {
  const apiKey = process.env.AICREDITS_API_KEY;
  if (!apiKey) return null;
  // The cache switch of the gateway ("cache": true, or cache_control on the rules) changed neither tokens nor bill on 23 Dec 2026, so it is not used.
  return createOpenAICompatible({ name: 'aicredits', baseURL: 'https://api.aicredits.in/v1', apiKey, includeUsage: true })(id);
}
function freeModel(id: string): LanguageModelV4 | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  const google = createOpenAICompatible({ name: 'google', baseURL: 'https://generativelanguage.googleapis.com/v1beta/openai', apiKey, includeUsage: true });
  return google(id);
}

/** The exact id decides where it runs. Null when the key for it is missing. */
export const modelById = (id: string) => (id.startsWith('gemini-') ? freeModel(id) : paidModel(id));

/** Without a spare: for the evals, where another model must not answer unnoticed. */
export const single = (model: LanguageModelV4): Brain => ({ model, used: () => model.modelId });

export function defaultBrain(): Brain | null {
  const main = paidModel(MAIN_MODEL);
  const spare = freeModel(SPARE_MODEL);
  if (main && spare) return withSpare(main, spare);
  const only = main ?? spare;
  return only && single(only);
}

/** The main model answers. When it fails before its first word (error, 402, too slow), the spare takes this message over. */
export function withSpare(main: LanguageModelV4, spare: LanguageModelV4): Brain {
  let current = main;
  const model: LanguageModelV4 = {
    specificationVersion: 'v4', provider: 'genie', modelId: main.modelId, supportedUrls: {},
    doGenerate: () => Promise.reject(new Error('Genie only streams')),
    async doStream(options) {
      if (current === main) {
        try {
          return await openStream(main, options);
        } catch (error) {
          if (options.abortSignal?.aborted) throw error;
          console.error(`${main.modelId} failed, ${spare.modelId} takes over:`, error instanceof Error ? error.message : error);
          current = spare;
        }
      }
      return openStream(spare, { ...options, prompt: signToolCalls(options.prompt) });
    },
  };
  return { model, used: () => current.modelId };
}

/** Waits for the first real part, because an error can also come inside a stream that has already begun. */
async function openStream(model: LanguageModelV4, options: LanguageModelV4CallOptions): Promise<LanguageModelV4StreamResult> {
  const slow = new AbortController();
  const timer = setTimeout(() => slow.abort(new Error(`no answer within ${FIRST_ANSWER_MS / 1000} seconds`)), FIRST_ANSWER_MS);
  try {
    const abortSignal = options.abortSignal ? AbortSignal.any([options.abortSignal, slow.signal]) : slow.signal;
    const result = await model.doStream({ ...options, abortSignal });
    const reader = result.stream.getReader();
    const first: LanguageModelV4StreamPart[] = [];
    for (;;) {
      const { done, value } = await reader.read();
      if (done) throw new Error('empty answer');
      if (value.type === 'error') throw value.error;
      first.push(value);
      if (value.type !== 'stream-start' && value.type !== 'response-metadata' && value.type !== 'ping' && value.type !== 'raw') break;
    }
    const stream = new ReadableStream<LanguageModelV4StreamPart>({
      start: (controller) => first.forEach((part) => controller.enqueue(part)),
      async pull(controller) {
        const { done, value } = await reader.read();
        if (done) controller.close();
        else controller.enqueue(value);
      },
      cancel: (reason) => reader.cancel(reason),
    });
    return { ...result, stream };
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
