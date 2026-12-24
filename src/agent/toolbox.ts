import { createMCPClient } from '@ai-sdk/mcp';
import { type InferUIMessageChunk, jsonSchema, tool, type ToolSet } from 'ai';
import { z } from 'zod';
import {
  type AskedFor, type Cart, type ChatQuestion, type ChatReceipt, type ChatRules, type ChatStep, type GenieMessage, type Order, type Preview, type Profile, type Refusal, refuse,
  type SearchResult, type ToolName, TOOLS,
} from '@/contract';
import { secondQuestion } from '@/domain/confirm';
import { mergeAsked, rulesInForce } from '@/domain/guard';
import { renameArguments } from '@/server/aliases';
import { logFault, withRequestId } from '@/server/fault';
import { serveMcp } from '@/server/mcp';
import { wishedCuisine } from './cuisines';
import { brief, describeCall, isFriendLine } from './describe';
import { numbersOf, onlyAsksAboutBill } from './keeps-bill';
import { readLimits } from './limits';
import { mayLower, namesNumber, readQuantity } from './quantity';
import { sentencesIn } from './sentences';
import { type ChatState, tighten, totalLimit } from './state';

export type Emit = (part: InferUIMessageChunk<GenieMessage>) => void;
export type CallLog = { name: ToolName; args: Record<string, unknown>; added: string[]; ok: boolean; refusal_code?: Refusal['code'] };
/** What one answer brought. `state` is the memory for the next message. */
export type TurnLog = {
  state: ChatState;
  tool_calls: CallLog[];
  searches: SearchResult[];
  question: ChatQuestion | null;
  receipt: ChatReceipt | null;
  order: Order | null;
};
type Facts = ({ ok: true } & Record<string, unknown>) | { ok: false; refusal: Refusal };

const EMPTY_CART: Cart = { restaurant: null, items: [], item_count: 0, total: 0 };
const NO_YES = 'Blocked by code: an order needs a receipt from an earlier answer and a newest message that is a clear yes. Show a receipt with preview_order and ask.';

const KEEP_QUANTITY = 'Blocked by code: the user did not ask for fewer. Keep the quantity and show the receipt with preview_order. Above the budget the user is asked for a second yes.';
/** A substitute is a choice of the user (D164). After a question Genie may not ask again (D39), so he offers without one. */
const noSubstitute = (dishes: string[], asked: boolean) => `Blocked by code: the user wants ${dishes.join(' and ')}, which is not possible, and has not agreed to another dish. `
  + `Add nothing now. Say why it is not possible and name the nearest dish that fits, with its price${asked ? '. Do not ask a question: say that you add it when the user says yes.' : ', and ask once if you should add it.'}`;
const NOT_AGREED = 'Blocked by code: the user agreed to the dish that you offered in your last answer, and to no other. Add that one. If it is not possible, say so and offer another.';
const ONLY_ASKS = 'Blocked by code: the user only asks about the bill and wishes no change. Leave the cart as it is and answer the question.';
const OPEN_QUESTION = 'Blocked by code: a question to the user is open. Wait for the answer.';
const CHANGES: ToolName[] = ['add_to_cart', 'update_cart_item', 'preview_order', 'place_order'];

/** A real MCP client of our own endpoint. Only its fetch is special: the request goes to the handler in this process. */
const connect = (token: string) => createMCPClient({
  transport: {
    type: 'http', url: 'http://localhost/mcp', headers: { authorization: `Bearer ${token}` },
    fetch: (url, init) => serveMcp(new Request(url, init)),
  },
});

/**
 * `mayOrder`: the newest message is a clear yes that was typed or tapped. `not_possible`: the only dishes it wishes for, and none can be had.
 * `agreed`: it says yes to an offer in place of such a dish, and these are the dishes of the offer.
 */
type Start = { token: string; profile: Profile; message: string; not_possible: string[]; agreed: string[]; state: ChatState; mayOrder: boolean; cart: Cart; emit: Emit };

/** All tools of one answer. Every call goes through `call`: rules of the user added, place_order guarded, the page told. */
export async function openToolbox({ token, profile, message, not_possible, agreed, state: before, mayOrder, cart: cartBefore, emit }: Start) {
  const mcp = await connect(token);
  const log: TurnLog = { state: { ...before, offered: [], instead: [] }, tool_calls: [], searches: [], question: null, receipt: null, order: null };
  // Only a receipt from an earlier answer can be ordered, and only while this answer has not changed the cart.
  let orderable = mayOrder ? before.receipt : null;
  let items = cartBefore.item_count;
  let lines = cartBefore.items;
  const quantity = readQuantity(message);
  const onlyAsks = cartBefore.items.length > 0 && onlyAsksAboutBill(message, [cartBefore.item_count, cartBefore.total, ...lines.flatMap((line) => [line.quantity, line.unit_price]), ...numbersOf(before.receipt?.receipt)]);
  const wished = wishedCuisine(message);
  /** The bill is above the budget or a limit, so fewer dishes would be Genie's way to save money. "Keep it under 300" is the user's own way. */
  let tooDear = secondQuestion(cartBefore.total, profile.budget).needed && readLimits(message).max_price === undefined;
  const maySink = (to: number) => mayLower(message) || namesNumber(message, to);
  const ownBefore = cartBefore.items.filter(({ name }) => !isFriendLine(name));
  // Dishes added in this answer. When the spare model takes over it may repeat the call, and the user asked only once.
  const justAdded = new Set<unknown>();
  /** How many stood there of a dish that this answer took out. Putting it back with fewer is taking dishes away too. */
  const takenOut = new Map<unknown, number>();

  const say = sentencesIn(before.language ?? 'English');

  let told = '';
  /** What holds for this order, for the page. Sent first, and again when a call has changed it. */
  const tellRules = (onCart: AskedFor | undefined) => {
    const { max_price, max_eta_minutes } = log.state.limits;
    const max_total = totalLimit(log.state.limits, items);
    const data: ChatRules = {
      ...rulesInForce(profile, mergeAsked(onCart ?? null, log.state.bans)),
      limits: { ...(max_price && { max_price }), ...(max_total && { max_total, ...(log.state.limits.whole_order && { whole_order: true }) }), ...(max_eta_minutes && { max_eta_minutes }) },
    };
    if (told === (told = JSON.stringify(data))) return;
    emit({ type: 'data-rules', id: 'rules', data });
  };
  tellRules(cartBefore.asked_for);

  const forgetReceipt = () => { orderable = null; log.receipt = null; log.state.receipt = null; };
  const showReceipt = (receipt: Preview['receipt'], confirmation_id: string, expires_at: string) => {
    log.receipt = { receipt_id: crypto.randomUUID(), expires_at, receipt };
    log.state.receipt = { ...log.receipt, confirmation_id };
    orderable = null;
    emit({ type: 'data-receipt', id: 'receipt', data: log.receipt });
  };
  const ask = (question: ChatQuestion) => {
    log.question = question;
    log.state.to_ask = [];
    emit({ type: 'data-question', data: question });
  };

  async function send(name: ToolName, args: Record<string, unknown>): Promise<Facts> {
    if (name === 'place_order') {
      if (!orderable) return refuse('CONFIRMATION_INVALID', NO_YES);
      args = { confirmation_id: orderable.confirmation_id };
    }
    try {
      const result = await mcp.callTool({ name, arguments: args });
      if (result.structuredContent) return result.structuredContent as Facts;
      const text = Array.isArray(result.content) && result.content[0]?.type === 'text' ? String(result.content[0].text) : 'Wrong arguments';
      return refuse('INVALID_INPUT', text);
    } catch (error) {
      const id = logFault(`Genie's call of ${name}`, error);
      const look = name === 'place_order' ? 'The order may stand. Say that you do not know it and that the user must check the orders' : 'Look at the cart before you go on';
      return refuse('TEMPORARY_ERROR', withRequestId(`The tool did not answer. Its effect is not known. ${look}.`, id));
    }
  }

  function learn(name: ToolName, id: string, facts: Facts, args: Record<string, unknown>) {
    const { state } = log;
    if (!facts.ok) {
      // A bill from before this one was not checked against what this one was refused for.
      if (name === 'preview_order') forgetReceipt();
      if (facts.refusal.code === 'OVER_LIMIT') {
        state.offered.push('price');
        tooDear = true;
      }
      if (facts.refusal.code === 'TOO_SLOW') state.offered.push('eta');
      const { confirmation_id, expires_at } = facts.refusal;
      if (name === 'place_order' && facts.refusal.code === 'SECOND_CONFIRMATION_NEEDED' && confirmation_id && expires_at && orderable) {
        const { receipt } = orderable;
        ask(say.second_yes(receipt.total, receipt.second_question.reasons));
        showReceipt(receipt, confirmation_id, expires_at);
      }
      return;
    }
    if (name === 'update_cart_item' || args.replace_cart) justAdded.clear();
    if (name === 'add_to_cart') {
      justAdded.add(args.dish_id);
      takenOut.delete(args.dish_id);
    }
    if (name === 'update_cart_item' && args.quantity === 0) {
      takenOut.set(args.dish_id, lines.find(({ dish_id, name: dish }) => dish_id === args.dish_id && !isFriendLine(dish))?.quantity ?? 0);
    }
    if (name === 'search_restaurants') {
      const search = facts as unknown as SearchResult;
      log.searches.push(search);
      const loosened = search.nearest_miss?.breaks.map(({ rule }) => rule) ?? [];
      state.offered = (['price', 'eta'] as const).filter((rule) => loosened.includes(rule));
      emit({ type: 'data-search', id, data: search });
    } else if (name === 'add_to_cart' || name === 'update_cart_item') {
      const cart = facts as unknown as Cart;
      items = cart.item_count;
      lines = cart.items;
      forgetReceipt();
      tellRules(cart.asked_for);
      emit({ type: 'data-cart', id: 'cart', data: cart });
    } else if (name === 'preview_order') {
      const { receipt, confirmation_id, expires_at } = facts as unknown as Preview;
      state.offered = [];
      tooDear = receipt.second_question.needed;
      if (args.max_total !== undefined) state.limits.portions ??= items;
      tellRules(receipt.asked_for);
      showReceipt(receipt, confirmation_id, expires_at);
    } else if (name === 'place_order') {
      log.order = facts as unknown as Order;
      const { order_id, total, items: dishes } = log.order;
      state.ordered = { order_id, total, dishes: dishes.map(({ name, quantity }) => `${quantity} x ${name}`) };
      items = 0;
      forgetReceipt();
      state.limits = {};
      emit({ type: 'data-order', data: log.order });
      emit({ type: 'data-cart', id: 'cart', data: EMPTY_CART });
    }
  }

  /** The user decides how many. Sets the quantity that the message names, and is true when a call would only take dishes away again. */
  function takesFewer(args: Record<string, unknown>, added: string[]): boolean {
    if (typeof args.quantity !== 'number' || args.quantity < 1) return false; // 0 removes a dish, as in a swap
    const now = lines.find(({ dish_id }) => dish_id === args.dish_id)?.quantity ?? 0;
    // The number counts for one dish. With more dishes of the user it is not known for which, so nothing is forced.
    if (quantity === undefined || lines.filter(({ name }) => !isFriendLine(name)).length !== 1) return tooDear && args.quantity < now && !maySink(args.quantity);
    if (args.quantity === quantity) return false;
    if (now === quantity) return true;
    args.quantity = quantity;
    added.push('quantity');
    return false;
  }

  /** A dish that comes back after it was taken out comes back as it was, unless the user asked for fewer. */
  function putBack(args: Record<string, unknown>, added: string[]) {
    const before = takenOut.get(args.dish_id);
    const given = typeof args.quantity === 'number' ? args.quantity : 1;
    if (before === undefined || given >= before || !(before === quantity || (tooDear && !maySink(given)))) return;
    args.quantity = before;
    added.push('quantity');
  }

  /** "Make it three" names the number the dish shall have. Adding three to the one that is there would make four. */
  function totalNotMore(name: ToolName, given: Record<string, unknown>): [ToolName, Record<string, unknown>] {
    const [line] = lines.filter(({ name: dish }) => !isFriendLine(dish));
    const { dish_id } = renameArguments(name, given);
    const isTotal = name === 'add_to_cart' && quantity !== undefined && ownBefore.length === 1 && ownBefore[0]!.dish_id === dish_id && line?.dish_id === dish_id;
    return isTotal ? ['update_cart_item', { dish_id, quantity }] : [name, given];
  }

  async function call(asked: ToolName, wanted: Record<string, unknown>, id: string = crypto.randomUUID()) {
    const [name, given] = totalNotMore(asked, wanted);
    if (CHANGES.includes(name)) {
      const { to_ask } = log.state;
      if (to_ask.length && !before.asked && !log.question && name !== 'place_order') {
        ask(say.unlabelled(to_ask));
      }
      if (log.question) return refuse('INVALID_INPUT', OPEN_QUESTION);
      if (onlyAsks && (name === 'add_to_cart' || name === 'update_cart_item')) return refuse('INVALID_INPUT', ONLY_ASKS);
    }
    // The model has no confirmation id, and one that it makes up must not reach the page or the log.
    const { args, added } = tighten(name, name === 'place_order' ? {} : given, log.state, items, wished);
    if (name === 'update_cart_item' && takesFewer(args, added)) return refuse('INVALID_INPUT', KEEP_QUANTITY);
    if (name === 'add_to_cart') {
      // What the user had in the cart before is no substitute and may come back.
      const isNew = !ownBefore.some(({ dish_id }) => dish_id === args.dish_id);
      if (not_possible.length && isNew) {
        log.state.instead!.push(String(args.dish_id));
        return refuse('INVALID_INPUT', noSubstitute(not_possible, before.asked));
      }
      if (agreed.length && isNew && !agreed.includes(String(args.dish_id))) return refuse('INVALID_INPUT', NOT_AGREED);
      putBack(args, added);
    }
    const step: ChatStep = { tool: name, says: describeCall(name, args), state: 'running', args, added };
    emit({ type: 'data-step', id, data: step });
    const repeated = name === 'add_to_cart' && justAdded.has(args.dish_id);
    const facts = await (repeated ? send('view_cart', {}) : send(name, args));
    const refusal_code = facts.ok ? undefined : facts.refusal.code;
    emit({ type: 'data-step', id, data: { ...step, state: facts.ok ? 'done' : 'refused', ...(refusal_code && { refusal_code }) } });
    log.tool_calls.push({ name, args, added, ok: facts.ok, ...(refusal_code && { refusal_code }) });
    learn(name, id, facts, args);
    return facts;
  }

  /** The tools as the server publishes them, plus ask_user, which is left out when the last answer was a question already. */
  async function forModel(): Promise<ToolSet> {
    const { tools } = await mcp.listTools();
    const set: ToolSet = Object.fromEntries(tools.filter(({ name }) => name in TOOLS).map(({ name, description, inputSchema }) => [name, tool({
      description,
      inputSchema: name === 'place_order' ? z.object({}) : jsonSchema<Record<string, unknown>>(inputSchema as Parameters<typeof jsonSchema>[0]),
      execute: async (args, { toolCallId }) => brief(name as ToolName, await call(name as ToolName, args as Record<string, unknown>, toolCallId)),
    })]));
    if (!before.asked) set.ask_user = tool({
      description: 'Ask the user one short question about one thing and end this answer. Only when you cannot act without the answer.',
      inputSchema: z.object({
        question: z.string().min(1).max(300).describe('One question, in the language of the user'),
        options: z.array(z.string().max(60)).max(4).default([]).describe('Up to 4 short answers to click'),
      }),
      execute: ({ question, options }) => { ask({ kind: 'clarify', question, options }); return { asked: true }; },
    });
    return set;
  }

  /** The receipt from before once more, with the same id. Nothing about it changes, so a tap on its button still counts. */
  const showAgain = ({ confirmation_id: _secret, ...receipt }: NonNullable<ChatState['receipt']>) => {
    log.receipt = receipt;
    emit({ type: 'data-receipt', id: 'receipt', data: receipt });
  };

  return { log, call, forModel, showAgain, close: () => mcp.close() };
}
