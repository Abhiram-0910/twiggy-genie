import { createOpenAICompatible } from '@ai-sdk/openai-compatible';
import type { LanguageModelV4 } from '@ai-sdk/provider';
import { withSpare } from './spare';

export { withSpare };

export const MAIN_MODEL = 'anthropic/claude-haiku-5.5';
export const SPARE_MODEL = 'gemini-3.5-flash-lite';

/** The balance fell by 10% more than the listed price in all four runs measured on 23 Dec 2026. The docs name no reason. */
const BILLED = 1.1;
/** Listed rupees per million tokens at AICredits, read on 23 Dec 2026. No cached price known: the full one counts. */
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

/** `free` false: nothing of this visitor may go to the free tier of Google, see src/voice/country.ts. */
export function defaultBrain(free = true): Brain | null {
  const main = paidModel(MAIN_MODEL);
  const spare = free ? freeModel(SPARE_MODEL) : null;
  if (main && spare) return withSpare(main, spare);
  const only = main ?? spare;
  return only && single(only);
}
