import { isDeepStrictEqual } from 'node:util';
import { isStepCount, type ModelMessage, streamText } from 'ai';
import type { ChatError, ChatErrorCode, ChatInput, ChatUsage, Profile } from '@/contract';
import { hearRules, viewCart } from '@/server/cart';
import { logFault } from '@/server/fault';
import { withShortToken } from '@/server/tokens';
import { clarification, leavesTheChoice } from './clarify';
import { asksForMore, isClearYes } from './clear-yes';
import { readCuisines } from './cuisines';
import { hintsFor } from './hints';
import { keepsBill } from './keeps-bill';
import { type Brain, costInRupees } from './models';
import { namedDishes } from './named';
import { PROMPT, recent, situation } from './prompt';
import { chatError, sentencesIn } from './sentences';
import { type ChatState, hearMessage } from './state';
import type { OpenChat } from './store';
import { type Emit, openToolbox, type TurnLog } from './toolbox';

export const MAX_STEPS = 8;
export const MAX_ANSWER_MS = 45_000;
/** Haiku's hidden thinking counts too. With 700, answers broke off in mid-sentence or came back empty (first eval run). */
const MAX_OUTPUT_TOKENS = 1500;

export const NO_USAGE: ChatUsage = { model: null, input_tokens: 0, cached_tokens: 0, output_tokens: 0, rupees: 0, ms: 0 };

export type Outcome = 'ordered' | 'second_question' | 'receipt' | 'question' | 'error' | 'talk';
export type GenieTurn = Omit<TurnLog, 'state'> & { text: string; outcome: Outcome; error: ChatError | null; usage: ChatUsage };

type Turn = { userId: string; profile: Profile; chat: OpenChat; input: Omit<ChatInput, 'id'>; brain: Brain | null; emit: Emit };

/** One message in, one answer out. Returns what happened and the chat as it must be stored. */
export async function playTurn({ userId, profile, chat, input, brain, emit }: Turn): Promise<{ turn: GenieTurn; chat: OpenChat }> {
  const started = Date.now();
  const clearYes = isClearYes(input.message);
  const state = hearMessage(chat.state, input.message, clearYes);
  const language = state.language ?? 'English';
  const say = sentencesIn(language);
  const usage: ChatUsage = { ...NO_USAGE };
  const finish = (log: TurnLog, text: string, error: ChatError | null, answer: ModelMessage[]) => {
    if (error) emit({ type: 'data-error', data: error });
    const asked = Boolean(log.question) || (!log.receipt && !log.order && /[?？]\s*$/.test(text));
    const outcome: Outcome = error ? 'error' : log.order ? 'ordered' : log.question?.kind === 'second_yes' ? 'second_question'
      : log.receipt ? 'receipt' : asked ? 'question' : 'talk';
    const { state: after, ...facts } = log;
    const proposed = asked ? readCuisines([log.question?.question ?? text, ...(log.question?.options ?? [])].join(', ')) : [];
    // After another question a yes belongs to that question, and after a wish for a change it belongs to the change. The receipt from before is over.
    const receipt = (asked || !keepsBill(input.message)) && !log.receipt ? null : after.receipt;
    // "A dessert too?" beside the bill: a typed yes is the answer to that, so it does not place the order.
    const besides = Boolean(log.receipt) && asksForMore(text);
    return {
      turn: { ...facts, text, outcome, error, usage: { ...usage, ms: Date.now() - started } },
      chat: { ...chat, state: { ...after, receipt, asked: asked || besides, proposed, just_shown: Boolean(log.receipt) && log.question?.kind !== 'clarify' && !besides }, messages: [...chat.messages, { role: 'user' as const, content: input.message }, ...answer] },
    };
  };
  const spokenBy = (text: string): ModelMessage[] => (text ? [{ role: 'assistant', content: text }] : []);

  if (clearYes && input.receipt_id && input.receipt_id !== state.receipt?.receipt_id) {
    const nothing: TurnLog = { state, tool_calls: [], searches: [], question: null, receipt: null, order: null };
    const error = chatError('RECEIPT_OUTDATED', language);
    return finish(nothing, '', error, spokenBy(error.message));
  }

  // Beside a question about something else, a typed or spoken yes answers that question. The button still means the receipt.
  const elsewhere = state.asked && !state.just_shown && !input.receipt_id;
  return withShortToken(userId, async (token) => {
    const newRules = !isDeepStrictEqual([state.bans, state.limits], [chat.state.bans, chat.state.limits]);
    const cart = newRules ? await hearRules(userId, state.bans) : await viewCart(userId);
    if (!cart.ok) throw new Error(cart.refusal.message);
    if (newRules && cart.item_count) emit({ type: 'data-cart', id: 'cart', data: cart }); // the page takes a bill away that was made by hand
    const { impossible, only } = namedDishes(input.message, profile, state.bans);
    const box = await openToolbox({ token, profile, message: input.message, not_possible: only, state, mayOrder: clearYes && !input.spoken && !elsewhere, cart, emit });
    try {
      // The button, or a yes right after the receipt, has only one meaning. No model is needed, so none can get it wrong.
      if (clearYes && state.receipt && !elsewhere && (input.receipt_id || state.just_shown || input.spoken)) {
        const text = input.spoken ? await askForTap(box, state.receipt, say) : await orderNow(box, say);
        emitText(emit, 'answer', text);
        return finish(box.log, text, null, spokenBy(text));
      }
      const unclear = clarification(input.message, profile, cart);
      if (unclear?.kind === 'restaurant' && state.asked) {
        const text = say.restaurant_missing(unclear.name);
        box.log.state.receipt = null;
        emitText(emit, 'answer', text);
        return finish(box.log, text, null, spokenBy(text));
      }
      if (unclear && !state.asked && !state.to_ask.length) {
        const question = unclear.kind === 'restaurant'
          ? `${say.restaurant_missing(unclear.name)} ${say.restaurant_question}`
          : unclear.kind === 'item' ? say.item_question : say.food_question;
        box.log.question = { kind: 'clarify', question, options: [] };
        emit({ type: 'data-question', data: box.log.question });
        return finish(box.log, '', null, spokenBy(question));
      }
      if (!brain) return finish(box.log, '', chatError('MODEL_UNAVAILABLE', language, logFault('Genie without a model key', undefined)), []);
      const facts = situation(profile, cart, state, impossible,
        await hintsFor(userId, input.message, state.bans, state.asked && leavesTheChoice(input.message)));
      const messages: ModelMessage[] = [...recent(chat.messages), { role: 'user', content: `Situation (from the server): ${facts}\n\nMessage: ${input.message}` }];
      const { text, error, request, answer } = await think({ brain, box, messages, usage, emit, say });
      return finish(box.log, text, error && chatError(error, language, request), answer);
    } finally {
      await box.close();
    }
  });
}

type Box = Awaited<ReturnType<typeof openToolbox>>;

const emitText = (emit: Emit, id: string, text: string) => {
  emit({ type: 'text-start', id });
  emit({ type: 'text-delta', id, delta: text });
  emit({ type: 'text-end', id });
};

type Say = ReturnType<typeof sentencesIn>;

/** Places the order of the receipt. When it can no longer be ordered as shown, it orders nothing and shows a new receipt. */
async function orderNow(box: Box, say: Say): Promise<string> {
  const placed = await box.call('place_order', {});
  if (placed.ok) return say.placed;
  if (box.log.question) return say.look_again;
  const why = say.refused[placed.refusal.code] ?? placed.refusal.message;
  if (placed.refusal.code === 'TEMPORARY_ERROR') return `${why} ${say.check_orders}`;
  const again = await box.call('preview_order', {});
  return `${why} ${again.ok ? say.new_receipt : again.refusal.message}`;
}

/** A spoken yes orders nothing: the microphone may have heard somebody else. The receipt comes again, for a tap on its button. */
async function askForTap(box: Box, receipt: NonNullable<ChatState['receipt']>, say: Say): Promise<string> {
  if (Date.parse(receipt.expires_at) > Date.now()) box.showAgain(receipt);
  else {
    const fresh = await box.call('preview_order', {});
    if (!fresh.ok) return fresh.refusal.message;
  }
  return say.spoken_yes;
}

type Thinking = { brain: Brain; box: Box; messages: ModelMessage[]; usage: ChatUsage; emit: Emit; say: Say };

/** A provider that names an unknown reason after a whole sentence has not broken off. */
const WHOLE_SENTENCE = /[.!?।…]["'”’)\s]*$/;

/** The loop of the model: at most 8 steps, one tool at a time, and a question ends it. */
async function think({ brain, box, messages, usage, emit, say }: Thinking) {
  const texts: string[] = [];
  const answer: ModelMessage[] = [];
  let step = 0;
  /** The model has said something since its last tool call. */
  let spoke = false;
  let error: ChatErrorCode | null = null;
  let ended = '';
  let request: string | undefined;
  const result = streamText({
    model: brain.model, instructions: PROMPT, messages, tools: await box.forModel(),
    toolCallConcurrency: 1, maxOutputTokens: MAX_OUTPUT_TOKENS, maxRetries: 0, timeout: { totalMs: MAX_ANSWER_MS },
    stopWhen: [isStepCount(MAX_STEPS), () => box.log.question !== null],
    onError: ({ error: cause }) => { request = logFault('Genie\'s model', cause); },
    onStepEnd: ({ usage: used, response }) => {
      step += 1;
      answer.push(...response.messages); // only those of this step
      const tokens = { input: used.inputTokens ?? 0, cached: used.inputTokenDetails.cacheReadTokens ?? 0, output: used.outputTokens ?? 0 };
      const rupees = costInRupees(brain.used(), tokens);
      usage.model = brain.used();
      usage.input_tokens += tokens.input;
      usage.cached_tokens += tokens.cached;
      usage.output_tokens += tokens.output;
      usage.rupees = usage.rupees === null || rupees === null ? null : usage.rupees + rupees;
    },
  });
  for await (const part of result.stream) {
    if (part.type === 'text-start') {
      texts.push('');
      emit({ type: 'text-start', id: `text-${texts.length}` });
    } else if (part.type === 'text-delta') {
      texts[texts.length - 1] += part.text;
      if (part.text.trim()) spoke = true;
      emit({ type: 'text-delta', id: `text-${texts.length}`, delta: part.text });
    } else if (part.type === 'text-end') emit({ type: 'text-end', id: `text-${texts.length}` });
    else if (part.type === 'tool-call') spoke = false;
    else if (part.type === 'finish-step') ended = part.finishReason;
    else if (part.type === 'abort') error = 'TIME_LIMIT';
    else if (part.type === 'error') error = 'MODEL_UNAVAILABLE';
  }
  let text = texts.map((piece) => piece.trim()).filter(Boolean).join('\n');
  const { question, receipt, order } = box.log;
  const cutOff = spoke && (error !== null || (ended !== 'stop' && ended !== 'tool-calls' && !WHOLE_SENTENCE.test(text)));
  const facts = question?.kind === 'second_yes' ? say.look_again : question ? null : receipt ? say.closing : order ? say.placed : null;
  const closing = [cutOff && (order ? say.cut_off : say.cut_off_nothing), facts].filter(Boolean).join(' ');
  if (closing && (error || cutOff || !spoke)) {
    emitText(emit, 'closing', closing);
    text = [text, closing].filter(Boolean).join('\n');
    answer.push({ role: 'assistant', content: closing });
    // Only the closing words are missing. Receipt and order were made by code and are real, so this is no error for the user.
    if (facts) error = null;
    else error ??= 'TEMPORARY_ERROR';
  }
  if (!error && !question && !receipt && !order) {
    if (step >= MAX_STEPS) error = 'STEP_LIMIT';
    else if (!text) error = 'TEMPORARY_ERROR';
  }
  if (error) request ??= logFault(`Genie ended with ${error} and`, undefined);
  return { text, error, request, answer };
}
