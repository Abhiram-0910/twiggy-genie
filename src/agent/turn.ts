import { isDeepStrictEqual } from 'node:util';
import { isStepCount, type ModelMessage, streamText } from 'ai';
import { ASK_AGAIN_ABOVE } from '@/contract/policy';
import type { ChatError, ChatErrorCode, ChatUsage, Profile, Receipt } from '@/contract';
import type { AnswerLanguage } from '@/contract/policy';
import { withoutFreed } from '@/domain/guard';
import { forgetRules, hearRules, keepLimit, rulesOnCart, viewCart } from '@/server/cart';
import { logFault } from '@/server/fault';
import { withShortToken } from '@/server/tokens';
import { addRules } from '@/domain/guard';
import { languageOfUser, saveLanguage } from '@/server/users';
import { chooseForOrder } from '@/server/kitchen';
import { listOrders } from '@/server/orders';
import type { MessageInput } from '@/voice/input';
import { readBoth } from '@/voice/rules';
import { alsoHeard, billAloud, questionAloud, spokenIn } from '@/voice/sentences';
import { voiceYes } from '@/voice/yes';
import { clarification, leavesTheChoice } from './clarify';
import { holdsYes, isClearYes, isOrderPhrase } from './clear-yes';
import { readCuisines } from './cuisines';
import { hintsFor } from './hints';
import { type Language, languageSpoken } from './language';
import { CHOSEN, languageChosen, languageWish } from './language-wish';
import { keepsBill } from './keeps-bill';
import { changesLimit, readLimits } from './limits';
import { type Brain, costInRupees } from './models';
import { namedDishes, offeredDishes, UNCLEAR } from './named';
import { asksElse, lastEnd, namesOther, withoutOrderQuestion } from './order-question';
import { settle } from './open-question';
import { talkOfProfile } from './profile-talk';
import { profileWish } from './profile-wish';
import { PROMPT, recent, situation } from './prompt';
import { talkOfCase } from './case-talk';
import { cheaperLines, readCheaper } from './cheaper';
import { disagrees, feelsIll, readComplaint, type Report } from './complaint';
import { isFriendLine } from './describe';
import { onlyCooks, onlyWishes, readChoice, readWishes, takesBack } from './requests';
import { cancelsNone, chatError, kitchenAsks, refusalIn, safetyQuestion, sentencesIn } from './sentences';
import { accepts, type ChatState, hearMessage, lifts, shownBill, textsOf } from './state';
import type { OpenChat } from './store';
import { type Emit, openToolbox, type TurnLog } from './toolbox';
import { refusesCancelling, speaksOfCancelling, whichOrder, withoutOrders } from './which-order';

export const MAX_STEPS = 8;
export const MAX_ANSWER_MS = 45_000;
/** Haiku's hidden thinking counts too. With 700, answers broke off in mid-sentence or came back empty (first eval run). */
const MAX_OUTPUT_TOKENS = 1500;

export const NO_USAGE: ChatUsage = { model: null, input_tokens: 0, cached_tokens: 0, output_tokens: 0, rupees: 0, ms: 0 };

export type Outcome = 'ordered' | 'second_question' | 'receipt' | 'question' | 'error' | 'talk';
export type GenieTurn = Omit<TurnLog, 'state'> & {
  text: string; outcome: Outcome; error: ChatError | null; usage: ChatUsage;
  /** What the live voice reads aloud. With a bill in it, `receipt_id` says which. */
  say?: { text: string; receipt_id?: string };
};

type Turn = {
  userId: string; profile: Profile; chat: OpenChat; input: Omit<MessageInput, 'id'>; brain: Brain | null; emit: Emit;
  /** What the server has just done of the same message, for the model. */
  done?: string;
  /** Code could not read the change of the profile that the message speaks of. */
  mayChange?: boolean;
};
type Played = { turn: GenieTurn; chat: OpenChat };

/** One message in, one answer out. Returns what happened and the chat as it must be stored. First what the message says about the profile (D327). What is left of it, mostly all of it, is about the order. */
export async function playTurn(asked: Turn): Promise<Played> {
  const { userId, input, emit } = asked;
  const { profile_ask, report, ...before } = asked.chat.state;
  const texts = textsOf(input.message, input);
  const heard = texts.filter(Boolean);
  if (!input.receipt_id && (report || (before.case_id && heard.every(disagrees)) || heard.some((text) => readComplaint(text) || feelsIll(text)))) {
    const played = await playCase(asked, before, heard, report);
    if (played) return played;
  }
  const wishes = texts.map((text) => profileWish(text, asked.profile, false));
  const chat = { ...asked.chat, state: before };
  const toOrder = () => playOrder({ ...asked, chat, mayChange: wishes.every((wish) => wish !== null && !wish.change && !wish.wants) });
  if (input.receipt_id || (!profile_ask && !wishes[0])) return toOrder();

  const started = Date.now();
  const [cart, { cap }, stored] = await Promise.all([viewCart(userId), rulesOnCart(userId), languageOfUser(userId)]);
  if (!cart.ok) throw new Error(cart.refusal.message);
  const choice = languageChosen(texts);
  const language = CHOSEN[choice ?? stored] ?? languageSpoken(input.message, input, before.language);
  const isNew = !chat.messages.length && !cart.item_count;
  const orderLimit = before.limits.max_total !== undefined || before.limits.max_price !== undefined || (!isNew && (cap?.max_total ?? cap?.max_price) !== undefined);
  const told = await talkOfProfile({ choice, userId, profile: asked.profile, state: asked.chat.state, input, cart, language, orderLimit });
  if (!told) return toOrder();

  const say = sentencesIn(language);
  // Beside a question the language waits as well: one yes for all that he asked for.
  const chosen = told.ask?.language ? null : told.language ?? choice;
  if (chosen) {
    await saveLanguage(userId, chosen);
    emit({ type: 'data-language', data: chosen, transient: true } as unknown as Parameters<Emit>[0]);
  }
  if (told.saved) emit({ type: 'data-profile', data: told.profile, transient: true } as unknown as Parameters<Emit>[0]);
  if (told.cart) emit({ type: 'data-cart', id: 'cart', data: told.cart });
  const open = told.receipt && Date.parse(told.receipt.expires_at) > Date.now() ? told.receipt : null;
  const around = (words: string) => [chosen && (chosen === 'auto' ? say.as_spoken : say.language_set), words, open && !told.rest && say.closing(open.receipt)].filter(Boolean).join(' ');
  const text = around(told.text);
  if (text) emitText(emit, 'profile', text);
  const freed = told.freed ?? { foods: [], diet: false };
  const state: ChatState = {
    ...before, language, receipt: open, just_shown: open !== null, asked: told.question !== null, proposed: [], offered: [], profile_ask: told.ask,
    bans: withoutFreed(before.bans ?? null, freed), to_ask: before.to_ask?.filter((food) => !freed.foods.includes(food)),
  };
  if (told.rest) {
    const { turn, chat: after } = await playOrder({ ...asked, input: { ...input, ...told.rest }, profile: told.profile, chat: { ...chat, state }, done: told.secret ? 'The profile of the user was changed, and he has been told.' : text });
    const { say: aloud } = turn;
    const both = aloud && { ...aloud, text: `${around(told.aloud ?? told.text)} ${aloud.text}` };
    return { turn: { ...turn, text: [text, turn.text].filter(Boolean).join('\n'), ...(both && { say: both }) }, chat: { ...after, state: { ...after.state, ...(both && after.state.aloud?.text && { aloud: { ...after.state.aloud, text: both.text } }) } } };
  }
  if (told.question) emit({ type: 'data-question', data: told.question });
  const receipt = open && shownBill(open);
  if (receipt) emit({ type: 'data-receipt', id: 'receipt', data: receipt });
  // A question about a change has its own spoken form. The one about the cart stands behind what was saved.
  const spoken = told.question && !told.text && told.aloud ? around(told.aloud) : [around(told.aloud ?? told.text), told.question?.question].filter(Boolean).join(' ');
  const misread = open !== null && before.aloud?.misread && before.aloud.receipt_id === open.receipt_id;
  const live = input.live === true;
  return {
    turn: {
      text, outcome: told.question ? 'question' : open ? 'receipt' : 'talk', question: told.question, receipt, order: null, tool_calls: [], searches: [], error: null,
      usage: { ...NO_USAGE, ms: Date.now() - started }, ...(live && { say: { text: spoken, ...(open && !misread && { receipt_id: open.receipt_id }) } }),
    },
    chat: {
      ...chat, state: { ...state, aloud: misread ? before.aloud : live && open ? { receipt_id: open.receipt_id, text: spoken, read_at: null } : undefined },
      // No model ever gets the address, so it does not stand in what a later answer reads.
      messages: [...chat.messages, { role: 'user', content: told.secret ? 'I spoke about my address.' : input.message }, { role: 'assistant', content: told.secret ? 'The server took care of the address.' : spoken }],
    },
  };
}

/** Food that has come and was not right. No model takes part, and an open bill ends, so that no yes can belong to two things. */
async function playCase({ userId, profile, input, chat, emit }: Turn, before: ChatState, texts: string[], report?: Report): Promise<Played | null> {
  const started = Date.now();
  const language = CHOSEN[await languageOfUser(userId)] ?? languageSpoken(input.message, input, before.language);
  const told = await talkOfCase({ userId, message: input.message, texts, report, case_id: before.case_id, language, rules: addRules(profile, before.bans ?? null) });
  if (!told) return null;
  const { text, question } = told;
  if (text) emitText(emit, 'answer', text);
  if (question) emit({ type: 'data-question', data: question });
  const words = [text, question?.question].filter(Boolean).join(' ');
  return {
    turn: {
      text, question, outcome: question ? 'question' : 'talk', receipt: null, order: null, tool_calls: [], searches: [], error: null,
      usage: { ...NO_USAGE, ms: Date.now() - started }, ...(input.live && { say: { text: words } }),
    },
    chat: {
      ...chat, state: { ...before, language, receipt: null, just_shown: false, asked: question !== null, offered: [], report: told.report, case_id: told.case_id ?? before.case_id, aloud: undefined },
      messages: [...chat.messages, { role: 'user', content: input.message }, { role: 'assistant', content: words }],
    },
  };
}

async function playOrder({ done, mayChange = false, userId, profile, chat, input, brain, emit }: Turn): Promise<Played> {
  const started = Date.now();
  const live = input.live === true;
  const spoken = live || input.spoken === true;
  const saysYes = isClearYes(input.message);
  // The word of a model is no proof: all of what was heard must be a yes as well.
  const clearYes = saysYes && (input.heard === undefined || isClearYes(input.heard));
  const phrase = clearYes && isOrderPhrase(input.heard ?? input.message);
  const [found, { open: onCart, asked: oldRules, cap: oldLimit }, stored] = await Promise.all([viewCart(userId), rulesOnCart(userId), languageOfUser(userId)]);
  if (!found.ok) throw new Error(found.refusal.message);
  const starts = !chat.messages.length && !found.item_count && (oldRules || oldLimit);
  if (starts) await forgetRules(userId);
  const seen = starts ? { ...found, asked_for: undefined } : found;
  const wishes = languageChosen(textsOf(input.message, input));
  if (wishes) await saveLanguage(userId, wishes);
  const chosen = CHOSEN[wishes ?? stored];
  const onlyLanguage = wishes !== null && textsOf(input.message, input).every((text) => !text || languageWish(text)?.only);
  // The words about the language are no part of an order.
  const cancels = textsOf(input.message, input).some((text) => speaksOfCancelling(text) && !refusesCancelling(text));
  const heard = textsOf(input.message, input).filter(Boolean);
  const choices = new Set(heard.map((text) => readChoice(text, speaksOfCancelling(text) && !refusesCancelling(text))));
  const choice = choices.size === 1 ? [...choices][0]! : null;
  /** A bare yes with no bill open may be meant for the question of the kitchen, which fits no yes. */
  const bareYes = saysYes && !chat.state.receipt && !chat.state.asked && chat.state.ordered !== undefined;
  const placed = chat.state.which_order || choice || bareYes || textsOf(input.message, input).some(speaksOfCancelling) ? await listOrders(userId) : null;
  /** The kitchen has said "can't", and the user decides. */
  const held = placed?.ok && !chat.state.which_order && !input.receipt_id ? placed.orders.filter(({ waiting_for }) => waiting_for === 'you') : [];
  const texts = textsOf(input.message, input).map((text) => withoutOrders(languageWish(text)?.rest ?? text, placed?.ok ? placed.orders : []));
  const { state, ask: comesUp } = settle(hearMessage(chat.state, input.message, clearYes, input, {
    avoided: profile.unlabelled_allergies, has_dish: seen.item_count > 0 || namedDishes(input.message, profile, chat.state.bans).open,
    on_lines: seen.items.filter(({ name }) => !isFriendLine(name)).flatMap(({ kitchen_requests }) => kitchen_requests ?? []).filter(({ kind }) => kind === 'leave_out').flatMap(({ text }) => readWishes(text).map(({ about }) => about)),
  }), chat.state.open ?? onCart, texts, { profile, cart: seen, messages: chat.messages }, chat.state.open_waits);
  const ask = comesUp || Boolean(chat.state.open_waits && state.open);
  state.open_waits = undefined;
  const tapped = chat.state.which_order?.find(({ label }) => label === input.message.trim());
  const keepsAll = chat.state.which_order !== undefined && cancelsNone(input.message);
  // Whoever cancels has a minute for it, so that comes first and the question right behind it. So does any answer to "which order?".
  const asksAfter = ask && (Boolean(tapped) || keepsAll || ((cancels || chat.state.which_order !== undefined) && brain !== null));
  state.language = chosen ?? state.language;
  const language = state.language ?? 'English';
  const say = sentencesIn(language);
  const usage: ChatUsage = { ...NO_USAGE };
  // Beside a question about something else, a typed or spoken yes answers that question. The button still means the receipt.
  const elsewhere = state.asked && !state.just_shown && !input.receipt_id;
  // After a wish for a change a yes belongs to the change, and a yes to another question belongs to that one. The receipt from before is over.
  const own = ownLimits(profile, state);
  const keeps = keepsBill(input.message, state.receipt?.receipt, own) && !(clearYes && elsewhere);
  /** A yes, clear or not, that belongs to the open bill. */
  const meansBill = saysYes && (clearYes || live) && state.receipt !== null && !elsewhere;
  /** He says yes to what he sees. Without the word of the page, or with another bill on the screen, the open one comes again. */
  const visible = state.receipt !== null && (input.receipt_id ?? input.on_screen) === state.receipt.receipt_id;
  const byVoice = spoken && meansBill && state.receipt ? voiceYes({ receipt: state.receipt, aloud: chat.state.aloud, clear: clearYes, phrase, seen: visible, live, now: started }) : null;
  const finish = (log: TurnLog, text: string, error: ChatError | null, answer: ModelMessage[]) => {
    if (error) emit({ type: 'data-error', data: error });
    const bill = openBill(log, keeps);
    // "A dessert too?" beside the bill: a typed yes is the answer to that, so it does not place the order.
    const besides = bill !== null && isBesides(text, bill.receipt, own);
    const asked = Boolean(log.question) || (bill ? besides : !log.order && /[?？]\s*$/.test(text));
    const outcome: Outcome = error ? 'error' : log.order ? 'ordered' : log.question?.kind === 'second_yes' ? 'second_question'
      : log.receipt ? 'receipt' : asked ? 'question' : 'talk';
    const { state: after, ...facts } = log;
    // The toolbox asks it too, when the model wants to put such a dish into the cart.
    const openAsked = after.open && log.question?.question === safetyQuestion(after.open, language).question;
    const proposed = asked ? readCuisines([log.question?.question ?? text, ...(log.question?.options ?? [])].join(', ')) : [];
    const receipt = (asked || !keeps) && !log.receipt ? null : after.receipt;
    // The answer ended with the question about this bill, so the next yes is no yes to an offer beyond a limit.
    const closed = bill !== null && !asked && !error;
    // After a lost answer of the checkout a yes shows what became of the order: an id orders once.
    const just_shown = lostOrder(log) || (log.receipt !== null && !besides && log.question?.kind !== 'clarify');
    // It stays so for this bill, also when its question is read right later on.
    const misread = bill !== null && chat.state.aloud?.misread === true && (byVoice === 'misread' || chat.state.aloud.receipt_id === bill.receipt_id);
    const say = live ? sayAloud({ bill: closed && !misread ? bill.receipt : null, fresh: log.receipt !== null && (byVoice === null || byVoice === 'order'), text, log, error }) : undefined;
    const aloud = bill && (misread || (say && closed)) ? { receipt_id: bill.receipt_id, text: misread || !say ? '' : say, read_at: null, ...(misread && { misread }) } : undefined;
    return {
      turn: { ...facts, text, outcome, error, usage: { ...usage, ms: Date.now() - started }, ...(say && { say: { text: say, ...(aloud?.text && { receipt_id: aloud.receipt_id }) } }) },
      chat: { ...chat, state: { ...after, open_waits: (ask && Boolean(after.open) && !openAsked) || undefined, receipt, asked, proposed, just_shown, aloud, ...(closed && { offered: [] }) }, messages: [...chat.messages, { role: 'user' as const, content: input.message }, ...answer] },
    };
  };
  /** What the voice reads: a new bill in the words of code, everything else as it stands on the page. */
  const sayAloud = ({ bill, fresh, text, log, error }: { bill: Receipt | null; fresh: boolean; text: string; log: TurnLog; error: ChatError | null }) => {
    const asks = log.question && !text.includes(log.question.question) ? log.question.question : '';
    const main = log.question?.kind === 'second_yes' ? `${log.question.question} ${spokenIn(language).say_order}` : bill && fresh ? [leadOf(text), billAloud(bill, language)].filter(Boolean).join(' ') : [text, asks, error?.message].filter(Boolean).join(' ');
    return [alsoHeard(readBoth(input.message, input.heard).extra, language), main].filter(Boolean).join(' ');
  };
  const spokenBy = (text: string): ModelMessage[] => (text ? [{ role: 'assistant', content: text }] : []);

  if (clearYes && input.receipt_id && input.receipt_id !== state.receipt?.receipt_id) {
    const nothing: TurnLog = { state, tool_calls: [], searches: [], question: null, receipt: null, order: null };
    const error = chatError('RECEIPT_OUTDATED', language);
    return finish(nothing, '', error, spokenBy(error.message));
  }

  return withShortToken(userId, async (token) => {
    const askOpen = (box: Box, open: NonNullable<ChatState['open']>) => {
      box.log.question = safetyQuestion(open, language);
      emit({ type: 'data-question', data: box.log.question });
      return box.log.question.question;
    };
    /** Only the language changes. An open bill or question comes again in the new one, and all that was agreed stays as it was. */
    const changeLanguage = (box: Box, choice: AnswerLanguage) => {
      const receipt = chat.state.receipt && Date.parse(chat.state.receipt.expires_at) > Date.now() ? chat.state.receipt : null;
      if (receipt) box.showAgain(receipt);
      if (state.open) askOpen(box, state.open);
      const text = [choice === 'auto' ? say.as_spoken : say.language_set, receipt && say.closing(receipt.receipt)].filter(Boolean).join(' ');
      emitText(emit, 'answer', text);
      const done = finish(box.log, text, null, spokenBy([text, box.log.question?.question].filter(Boolean).join(' ')));
      const { aloud, just_shown } = done.chat.state;
      return { ...done, chat: { ...done.chat, state: { ...chat.state, language, aloud, just_shown: receipt ? just_shown : chat.state.just_shown, open: state.open, open_waits: undefined } } };
    };
    // The limit on the cart may come from another chat, so a yes beyond it must reach the cart also when this chat has none.
    // The same amount named again counts for the cart as it is now.
    const newLimit = lifts(chat.state, input.message, clearYes, 'price', input) || textsOf(input.message, input).some((text) => readLimits(text).max_price !== undefined)
      || state.limits.max_total !== chat.state.limits.max_total || state.limits.max_price !== chat.state.limits.max_price || state.limits.whole_order !== chat.state.limits.whole_order;
    const newEta = lifts(chat.state, input.message, clearYes, 'eta', input) || textsOf(input.message, input).some((text) => readLimits(text).max_eta_minutes !== undefined)
      || state.limits.max_eta_minutes !== chat.state.limits.max_eta_minutes;
    const newOpen = !isDeepStrictEqual(state.open ?? null, onCart);
    const newRules = newLimit || newEta || newOpen || !isDeepStrictEqual([state.bans, state.limits], [chat.state.bans, chat.state.limits]);
    const cart = newRules ? await hearRules(userId, state.bans, newLimit ? { ...state.limits, below: state.below } : undefined, newOpen ? state.open ?? null : undefined, newEta ? state.limits.max_eta_minutes ?? null : undefined) : seen;
    if (!cart.ok) throw new Error(cart.refusal.message);
    if (newRules && cart.item_count) emit({ type: 'data-cart', id: 'cart', data: cart }); // the page takes a bill away that was made by hand
    const { impossible, only, open } = namedDishes(input.message, profile, state.bans);
    const box = await openToolbox({ userId, token, profile, message: input.message, texts: textsOf(input.message, input).filter(Boolean), saysYes: clearYes, not_possible: only, agreed: !open && textsOf(input.message, input).some((text) => accepts(text, clearYes) || holdsYes(text)) ? state.instead ?? [] : [], talked: chat.messages.length > 0, state, mayOrder: visible && (spoken ? byVoice === 'order' : clearYes && !elsewhere), mayChange, cart, emit });
    try {
      if (wishes) {
        emit({ type: 'data-language', data: wishes, transient: true } as unknown as Parameters<Emit>[0]); // for the control on the page, no part of the history
        if (onlyLanguage) return changeLanguage(box, wishes);
      }
      // The button, or a yes to the bill on the screen, has only one meaning. No model is needed, so none can get it wrong.
      if (meansBill && state.receipt) {
        const text = byVoice ? await answerYes(byVoice, box, state.receipt, language) : visible ? await orderNow(box, language) : await comesAgain(box, state.receipt, language);
        emitText(emit, 'answer', text);
        return finish(box.log, text, null, spokenBy(text));
      }
      // The note on the bill names a cheaper dish of the same name, and this message takes it.
      const swaps = cheaperLines(cart.items, profile, state.bans);
      const takes = heard.map((text) => readCheaper(text, swaps));
      if (takes[0] && takes.every((taken) => isDeepStrictEqual(taken, takes[0])) && !state.open && !state.to_ask.length) {
        const [swap, ...others] = takes[0];
        if (others.length) {
          box.log.question = say.which_cheaper(takes[0].map(({ line }) => line.name));
          emit({ type: 'data-question', data: box.log.question });
          return finish(box.log, '', null, spokenBy(box.log.question.question));
        }
        const taken = await box.takeCheaper(swap!.line, swap!.cheaper.dish.id);
        const made = taken.ok ? await box.call('preview_order', {}) : taken;
        const text = [taken.ok && say.swapped(swap!.line.name, swap!.cheaper.dish.price, swap!.line.unit_price), made.ok ? say.closing(box.log.receipt!.receipt) : box.log.question ? '' : refusalIn(language, made.refusal)].filter(Boolean).join(' ');
        emitText(emit, 'answer', text);
        return finish(box.log, text, null, spokenBy(text));
      }
      // Nothing but wishes to the kitchen, for dishes that are in the cart: code writes them down and makes the new bill.
      const dishes = cart.items.filter(({ name }) => !isFriendLine(name)).map(({ name }) => name);
      if (dishes.length && !state.open && !state.to_ask.length && heard.every((text) => onlyWishes(text, dishes, chat.state.asks_dish)) && (state.wishes?.length || heard.some((text) => takesBack(text).length))) {
        const made = await box.call('preview_order', {});
        const text = [box.kitchen.asked.length && say.asked_kitchen([...new Set(box.kitchen.asked)]), ...box.kitchen.refused.map((refusal) => refusalIn(language, refusal)), made.ok ? say.closing(box.log.receipt!.receipt) : box.log.question ? '' : refusalIn(language, made.refusal)].filter(Boolean).join(' ');
        if (text) emitText(emit, 'answer', text);
        return finish(box.log, text, null, spokenBy(text || box.log.question!.question));
      }
      if (ask && state.open && !asksAfter) return finish(box.log, '', null, spokenBy(askOpen(box, state.open)));
      // "Place the order" without a bill on the screen: first the bill and its question.
      if (spoken && phrase && !state.receipt && !elsewhere && cart.item_count) {
        const made = await box.call('preview_order', {});
        const text = made.ok ? say.closing(box.log.receipt!.receipt) : box.log.question ? '' : refusalIn(language, made.refusal);
        if (text) emitText(emit, 'answer', text);
        return finish(box.log, text, null, spokenBy(text || box.log.question!.question));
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
      /** What became of the orders, and behind it the question that had to wait. */
      const closeWith = (text: string) => {
        emitText(emit, 'answer', text);
        return finish(box.log, text, null, spokenBy([text, asksAfter && state.open && askOpen(box, state.open)].filter(Boolean).join(' ')));
      };
      if (keepsAll) return closeWith(say.kept);
      // The question of the kitchen has two answers, and code reads both. Anything else that could be one of them gets the question again.
      // Cancelling goes by the same rule as everywhere (D289): only the order that he means. Else the question which one follows below.
      const named = choice === 'cancel' && placed?.ok ? new Set(heard.map((text) => whichOrder(text, placed.orders, undefined, false))) : null;
      const waiting = !named ? held : held.filter(({ order_id }) => named.size === 1 && named.has(order_id));
      const isMeant = choice === 'cook_as_it_is' ? heard.every((text) => onlyCooks(text, waiting.flatMap(({ items }) => items.map(({ name }) => name)))) : choice === 'cancel' || bareYes;
      if (waiting.length && isMeant) {
        const [order, ...others] = waiting;
        if (others.length) return closeWith(say.tap_order);
        if (choice) {
          const done = await chooseForOrder(userId, order!.order_id, choice);
          if (done.ok) emit({ type: 'data-order', data: done.order });
          return closeWith(!done.ok ? refusalIn(language, done.refusal) : choice === 'cancel' ? say.cancelled : say.cooks);
        }
        if (!choice) {
          box.log.question = { kind: 'clarify', ...kitchenAsks(order!, language) };
          emit({ type: 'data-question', data: box.log.question });
          return finish(box.log, '', null, spokenBy(box.log.question.question));
        }
      }
      // A tap on one of the orders that the last answer named. No model is needed for it.
      if (tapped) {
        // By hand, on the page of the orders, in the meantime.
        const isGone = placed?.ok && placed.orders.some(({ order_id, status }) => order_id === tapped.order_id && status === 'CANCELLED');
        const gone = isGone ? { ok: true as const } : await box.call('cancel_order', {});
        return closeWith(gone.ok ? say.cancelled : refusalIn(language, gone.refusal));
      }
      if (!brain) return finish(box.log, '', chatError('MODEL_UNAVAILABLE', language, logFault('Genie without a model key', undefined)), []);
      const facts = situation(profile, cart, state, impossible,
        await hintsFor(userId, input.message, state.bans, state.asked && leavesTheChoice(input.message)), chosen, [done, wishes && 'The answers, the page and the voice are in the language that he named now.'].filter(Boolean).join(' '));
      const messages: ModelMessage[] = [...recent(chat.messages), { role: 'user', content: `Situation (from the server): ${facts}\n\nMessage${live ? ' (spoken; the answer is read aloud to the user, so at most two short sentences, no list)' : ''}: ${input.message}` }];
      // The limit itself was the wish, so code says what holds now. The profile stays, and with it the second question above its budget.
      const sum = state.limits.max_total;
      const newSum = sum !== undefined && sum !== chat.state.limits.max_total && textsOf(input.message, input).some(changesLimit) ? say.limit_set(sum, profile.budget) : '';
      if (newSum) emitText(emit, 'limit', newSum);
      const { text: said, error, request, answer } = await think({ brain, box, messages, usage, emit, say, keeps, own });
      // Also without a new bill the wishes go to their dishes, before anybody orders from the page.
      if (box.log.state.wishes?.length && !box.log.order && !box.log.question && !error) await box.writeForKitchen();
      const refusedWishes = box.kitchen.refused.map((refusal) => refusalIn(language, refusal)).join(' ');
      if (refusedWishes) emitText(emit, 'kitchen', refusedWishes);
      const text = [newSum, said, refusedWishes].filter(Boolean).join('\n');
      const tried = box.log.state.instead ?? [];
      const added = box.log.tool_calls.some(({ name, ok }) => ok && name === 'add_to_cart');
      if (only.length || tried.length || (state.instead?.length && !open && !added)) {
        const seen = box.log.searches.flatMap(({ restaurants, nearest_miss }) => [...restaurants.flatMap(({ dishes }) => dishes), ...(nearest_miss ? [nearest_miss.dish] : [])]).map(({ dish_id }) => dish_id);
        const offer = offeredDishes({ text: [text, box.log.question?.question].join(' '), tried, seen, own }, profile, state.bans);
        // An answer to a question in between offers nothing new, so the offer from before stands.
        box.log.state.instead = offer[0] === UNCLEAR && !only.length && !tried.length ? state.instead : offer;
      }
      const filled = box.log.tool_calls.some(({ name, ok }) => ok && (name === 'add_to_cart' || name === 'update_cart_item'));
      if (filled && (box.log.state.limits.max_price ?? box.log.state.limits.max_eta_minutes) !== undefined) await keepLimit(userId, { ...box.log.state.limits, below: box.log.state.below });
      if (asksAfter && state.open && !box.log.question) endWith(answer, askOpen(box, state.open));
      return finish(box.log, text, error && chatError(error, language, request), answer);
    } finally {
      await box.close();
    }
  });
}

/** The first sentence of Genie beside a new bill, "That is not sold here, so I took the closest one.". With a number in it only code may say it. */
const leadOf = (text: string) => { const [first = ''] = text.trim().split(/(?<=[.!।])\s/); return first.length <= 140 && !/[\p{N}₹?？]/u.test(first) && /[.!।]$/.test(first) ? first : ''; };

/** Numbers that the user or the rules set. They may stand beside a bill without being on it. */
const ownLimits = ({ budget }: Profile, { limits }: ChatState): number[] => (
  [budget, ASK_AGAIN_ABOVE, limits.max_price, limits.max_total, limits.max_eta_minutes].filter((number) => typeof number === 'number')
);
/** The text asks for something else, or names other numbers than the bill. The next typed yes then belongs to that and not to the bill (D188, D199). */
const isBesides = (text: string, bill: Receipt, own: number[]) => asksElse(text, bill) || namesOther(text, bill, own);

/** The bill that a yes to this answer may order: a new one, or the one from before when the message wished for no change. */
const openBill = (log: TurnLog, keeps: boolean) => log.receipt ?? (keeps && !log.question && !log.order && !lostOrder(log) ? log.state.receipt : null);
/** The checkout was called and its answer never came. */
const lostOrder = (log: TurnLog) => !log.order && log.tool_calls.some(({ name, refusal_code }) => name === 'place_order' && refusal_code === 'TEMPORARY_ERROR');

type Box = Awaited<ReturnType<typeof openToolbox>>;

const emitText = (emit: Emit, id: string, text: string) => {
  emit({ type: 'text-start', id });
  emit({ type: 'text-delta', id, delta: text });
  emit({ type: 'text-end', id });
};

type Say = ReturnType<typeof sentencesIn>;

/** Places the order of the receipt. When it can no longer be ordered as shown, it orders nothing and shows a new receipt. */
async function orderNow(box: Box, language: Language): Promise<string> {
  const say = sentencesIn(language);
  const placed = await box.call('place_order', {});
  if (placed.ok) return say.placed;
  if (box.log.question) return say.look_again;
  if (placed.refusal.code === 'TEMPORARY_ERROR') return say.order_unknown;
  const why = refusalIn(language, placed.refusal);
  const again = await box.call('preview_order', {});
  return `${why} ${again.ok ? `${say.new_receipt} ${say.closing(box.log.receipt!.receipt)}` : refusalIn(language, again.refusal)}`;
}

/** The bill once more with these words beside it. When its time is over, a new one takes its place. */
async function showBill(box: Box, receipt: NonNullable<ChatState['receipt']>, words: string, language: Language): Promise<string> {
  if (Date.parse(receipt.expires_at) > Date.now()) box.showAgain(receipt);
  else {
    const fresh = await box.call('preview_order', {});
    if (!fresh.ok) return refusalIn(language, fresh.refusal);
  }
  return words;
}

/** A typed yes to a bill that he does not see. The second question comes back as that question. */
async function comesAgain(box: Box, receipt: NonNullable<ChatState['receipt']>, language: Language): Promise<string> {
  const say = sentencesIn(language);
  if (receipt.second && Date.parse(receipt.expires_at) > Date.now()) {
    box.askSecond(receipt);
    return say.look_again;
  }
  const words = await showBill(box, receipt, say.here, language);
  return box.log.receipt ? `${words} ${say.closing(box.log.receipt.receipt)}` : words;
}

/** A spoken yes: one that counts orders. For any other one the bill comes again, with its question or with what to say or do. */
async function answerYes(does: NonNullable<ReturnType<typeof voiceYes>>, box: Box, receipt: NonNullable<ChatState['receipt']>, language: Language): Promise<string> {
  const { again, misread, say_order } = spokenIn(language);
  const say = sentencesIn(language);
  if (does === 'order') {
    const text = await orderNow(box, language);
    return box.log.question?.kind === 'second_yes' ? `${text} ${say_order}` : text;
  }
  if (does === 'misread') return showBill(box, receipt, misread, language);
  if (does === 'words') return showBill(box, receipt, `${say.spoken_yes} ${say_order}`, language);
  if (does === 'second' && Date.parse(receipt.expires_at) > Date.now()) {
    box.askSecond(receipt);
    return `${say.look_again} ${say_order}`;
  }
  const shown = await showBill(box, receipt, again, language);
  return box.log.receipt ? `${shown} ${questionAloud(box.log.receipt.receipt, language)}` : shown;
}

type Thinking = { brain: Brain; box: Box; messages: ModelMessage[]; usage: ChatUsage; emit: Emit; say: Say; keeps: boolean; own: number[] };

/** Writes the closing words into the history as part of the same answer, in place of the question that the page did not show. */
function endWith(answer: ModelMessage[], closing: string, bill?: Receipt) {
  const last = answer.at(-1);
  if (last?.role !== 'assistant') return void answer.push({ role: 'assistant', content: closing });
  const parts = typeof last.content === 'string' ? [{ type: 'text' as const, text: last.content }] : last.content;
  last.content = [...parts.map((part) => (bill && part.type === 'text' ? { ...part, text: withoutOrderQuestion(part.text, bill) } : part))
    .filter((part) => part.type !== 'text' || part.text.trim()), { type: 'text', text: closing }];
}

/** A provider that names an unknown reason after a whole sentence has not broken off. */
const WHOLE_SENTENCE = /[.!?।…]["'”’)\s]*$/;

/** The loop of the model: at most 8 steps, one tool at a time, and a question ends it. */
async function think({ brain, box, messages, usage, emit, say, keeps, own }: Thinking) {
  const texts: string[] = [];
  const answer: ModelMessage[] = [];
  let step = 0;
  /** The model has said something since its last tool call. */
  let spoke = false;
  let error: ChatErrorCode | null = null;
  let ended = '';
  let request: string | undefined;
  /** Text behind the last finished sentence. Beside a bill it waits: if it becomes "Shall I place it?", the code asks that instead. */
  let held = '';
  const tell = (more: string, whole: boolean) => {
    const bill = openBill(box.log, keeps)?.receipt;
    const all = held + more;
    const end = whole || !bill ? all.length : lastEnd(all);
    held = all.slice(end);
    const delta = bill ? withoutOrderQuestion(all.slice(0, end), bill) : all.slice(0, end);
    if (all.slice(0, end).trim()) spoke = true; // also when it was only the question that code asks itself
    if (!delta) return;
    texts[texts.length - 1] += delta;
    emit({ type: 'text-delta', id: `text-${texts.length}`, delta });
  };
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
    } else if (part.type === 'text-delta') tell(part.text, false);
    else if (part.type === 'text-end') {
      tell('', true);
      emit({ type: 'text-end', id: `text-${texts.length}` });
    }
    else if (part.type === 'tool-call') spoke = false;
    else if (part.type === 'finish-step') ended = part.finishReason;
    else if (part.type === 'abort') error = 'TIME_LIMIT';
    else if (part.type === 'error') error = 'MODEL_UNAVAILABLE';
  }
  if (held) tell('', true);
  let text = texts.map((piece) => piece.trim()).filter(Boolean).join('\n');
  const { question, receipt, order } = box.log;
  const cutOff = spoke && (error !== null || (ended !== 'stop' && ended !== 'tool-calls' && !WHOLE_SENTENCE.test(text)));
  const lost = lostOrder(box.log);
  const bill = openBill(box.log, keeps)?.receipt;
  const broken = error !== null || cutOff || !spoke;
  // The question about the order ends every whole answer beside an open bill, unless the model has asked for something else.
  const closes = bill && (receipt || !broken) && !isBesides(text, bill, own);
  const facts = question?.kind === 'second_yes' ? say.look_again : question ? null : lost ? say.order_unknown
    : bill ? [receipt && broken && say.here, closes && say.closing(bill)].filter(Boolean).join(' ') : order && broken ? say.placed : null;
  const closing = [cutOff && (order || lost ? say.cut_off : say.cut_off_nothing), facts].filter(Boolean).join(' ');
  if (closing && (closes || lost || broken)) {
    emitText(emit, 'closing', closing);
    text = [text, closing].filter(Boolean).join('\n');
    endWith(answer, closing, bill);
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
