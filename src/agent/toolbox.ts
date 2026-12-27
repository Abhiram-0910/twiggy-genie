import { isDeepStrictEqual } from 'node:util';
import { createMCPClient } from '@ai-sdk/mcp';
import { type InferUIMessageChunk, jsonSchema, tool, type ToolSet } from 'ai';
import { z } from 'zod';
import {
  type AskedFor, type Cart, type ChatQuestion, type ChatReceipt, type ChatRules, type ChatStep, type GenieMessage, type Order, type Preview, type Profile, type Refusal, refuse,
  type SearchResult, type ToolName, TOOLS,
} from '@/contract';
import { DIETS } from '@/contract/catalog';
import { secondQuestion } from '@/domain/confirm';
import { addRules, checkDish, isUnlabelled, mergeAsked, readAsk, refuseAtLimit, refuseDear, rulesInForce } from '@/domain/guard';
import { renameArguments } from '@/server/aliases';
import { catalog } from '@/server/catalog';
import { logFault, withRequestId } from '@/server/fault';
import { serveMcp } from '@/server/mcp';
import { listOrders } from '@/server/orders';
import { wishedCuisine } from './cuisines';
import { brief, describeCall, isFriendLine, resultOf } from './describe';
import { numbersOf, onlyAsksAboutBill } from './keeps-bill';
import { readLimits } from './limits';
import { UNCLEAR } from './named';
import { withoutKitchens } from './order-question';
import { askToSave } from './profile-talk';
import { provenChange } from './profile-wish';
import { leavesNumber, mayLower, namesNumber, readQuantity } from './quantity';
import { dishesOf, judgeWish, readWishes, saidBy, speaksOfHarm, takesBack } from './requests';
import { safetyQuestion, sentencesIn } from './sentences';
import { readSort } from './sort-wish';
import { type ChatState, tighten, totalLimit } from './state';
import { openOrders, refusesCancelling, whichOrder } from './which-order';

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
  + `Add nothing now. Say why it is not possible and name the nearest dish that fits, with its full name and its price${asked ? '. Do not ask a question: say that you add it when the user says yes.' : ', and ask once if you should add it.'}`;
const NOT_AGREED = 'Blocked by code: the user agreed to the dish that you offered in your last answer, and to no other. Add that one. If it is not possible, say so and offer another.';
const NOT_CLEAR = 'Blocked by code: it is not clear which dish the user agreed to. Add nothing. Name one dish with its full name, its restaurant and its price, and ask if you should add that one.';
const ONLY_ASKS = 'Blocked by code: the user only asks about the bill and wishes no change. Leave the cart as it is and answer the question.';
const OPEN_QUESTION = 'Blocked by code: a question to the user is open. Wait for the answer.';
const whichUnclear = (labels: string[]) => `Blocked by code: the user has not said which order to cancel, so nothing was cancelled. Open orders: ${labels.join('; ')}. Name them by restaurant and total and wait for the answer.`;
const KEEP_ORDERS = 'Blocked by code: the user does not want an order cancelled. Nothing was cancelled.';
const CHANGES: ToolName[] = ['add_to_cart', 'update_cart_item', 'preview_order', 'place_order'];

/** A real MCP client of our own endpoint. Only its fetch is special: the request goes to the handler in this process. */
const connect = (token: string) => createMCPClient({
  transport: {
    type: 'http', url: 'http://localhost/mcp', headers: { authorization: `Bearer ${token}` },
    fetch: (url, init) => serveMcp(new Request(url, init)),
  },
});

/**
 * `mayOrder`: the newest message is a clear yes that was typed or tapped, or a spoken one that counts (src/voice/yes.ts). `not_possible`: the only dishes it wishes for, and none can be had.
 * `agreed`: it says yes to an offer in place of such a dish, and these are the dishes of the offer. `talked`: it is not the first message of this chat.
 */
type Start = { userId: string; token: string; profile: Profile; message: string; /** What he said, for a spoken message in both forms. */ texts: string[]; saysYes: boolean; not_possible: string[]; agreed: string[]; talked: boolean; state: ChatState; mayOrder: boolean; /** The message speaks of the profile, and code could not read what shall change. */ mayChange: boolean; cart: Cart; emit: Emit };

/** All tools of one answer. Every call goes through `call`: rules of the user added, place_order guarded, the page told. */
export async function openToolbox({ userId, token, profile, message, texts, saysYes, not_possible, agreed, talked, state: before, mayOrder, mayChange, cart: cartBefore, emit }: Start) {
  const mcp = await connect(token);
  const log: TurnLog = { state: { ...before, offered: [], instead: [], which_order: undefined, asks_dish: undefined }, tool_calls: [], searches: [], question: null, receipt: null, order: null };
  /** Wishes that were written at a dish in this answer, and the reasons against others. */
  const kitchen: { asked: string[]; refused: Refusal[] } = { asked: [], refused: [] };
  // Only a receipt from an earlier answer can be ordered, and only while this answer has not changed the cart.
  let orderable = mayOrder ? before.receipt : null;
  let items = cartBefore.item_count;
  let lines = cartBefore.items;
  let restaurant = cartBefore.restaurant?.restaurant_id;
  const quantity = readQuantity(message);
  const onlyAsks = cartBefore.items.length > 0 && onlyAsksAboutBill(message, [cartBefore.item_count, cartBefore.total, ...lines.flatMap((line) => [line.quantity, line.unit_price]), ...numbersOf(before.receipt?.receipt)]);
  const wished = wishedCuisine(message);
  const sort = readSort(message);
  /** The order that this answer has cancelled. A model that calls twice must not take the next one too. */
  let cancelled: string | null = null;
  /** The bill is above the budget or a limit, so fewer dishes would be Genie's way to save money. "Keep it under 300" is the user's own way. */
  let tooDear = secondQuestion(cartBefore.total, profile.budget).needed && readLimits(message).max_price === undefined;
  const maySink = (to: number) => mayLower(message) || namesNumber(message, to);
  const ownBefore = cartBefore.items.filter(({ name }) => !isFriendLine(name));
  // Dishes added in this answer. When the spare model takes over it may repeat the call, and the user asked only once.
  const justAdded = new Set<unknown>();
  /** How many stood there of a dish that this answer took out. Putting it back with fewer is taking dishes away too. */
  const takenOut = new Map<unknown, number>();

  /** Dishes that this answer brought in, and the one that got the number of the dish whose place it took. */
  const putIn = new Map<unknown, number>();
  let swapped: { dish_id: unknown; quantity: number } | null = null;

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
  const showReceipt = (receipt: Preview['receipt'], confirmation_id: string, expires_at: string, second?: true) => {
    log.receipt = { receipt_id: crypto.randomUUID(), expires_at, receipt };
    log.state.receipt = { ...log.receipt, confirmation_id, ...(second && { second }) };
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
    if (name === 'add_to_cart') {
      // A dish that breaks a food rule is refused by the server for that, because it is the more serious reason.
      const rules = addRules(profile, log.state.bans);
      const dear = refuseDear(log.state.limits.max_price, catalog.dishes.filter((dish) => dish.id === args.dish_id && checkDish(rules, dish).allowed), '', log.state.below);
      if (dear) return dear;
    }
    // Said for each portion, it holds for a dish that was there before too. "Under 100" for a new dish does not.
    const { max_price, max_total } = log.state.limits;
    if (name === 'preview_order' && max_price !== max_total) {
      const own = lines.filter((line) => !isFriendLine(line.name)).map(({ dish_id }) => dish_id);
      const dear = refuseDear(max_price, catalog.dishes.filter((dish) => own.includes(dish.id) && checkDish(addRules(profile, log.state.bans), dish).allowed), '', log.state.below);
      if (dear) return dear;
    }
    // The tool includes its limit, so "under 300" with a total of exactly 300 is refused here. A food rule comes first, as it is the more serious one.
    const total = lines.reduce((sum, { unit_price, quantity: count }) => sum + unit_price * count, 0);
    const atLimit = name === 'preview_order' ? refuseAtLimit(total, totalLimit(log.state.limits, items), log.state.below) : undefined;
    try {
      const result = await mcp.callTool({ name, arguments: args });
      const facts = result.structuredContent as Facts | undefined;
      if (facts) return facts.ok && atLimit ? atLimit : facts;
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
        showReceipt(receipt, confirmation_id, expires_at, true);
      }
      return;
    }
    if ((name === 'update_cart_item' && !args.kitchen_requests) || args.replace_cart) justAdded.clear();
    if (name === 'add_to_cart') {
      justAdded.add(args.dish_id);
      takenOut.delete(args.dish_id);
      if (!ownBefore.some(({ dish_id }) => dish_id === args.dish_id)) putIn.set(args.dish_id, typeof args.quantity === 'number' ? args.quantity : 1);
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
      const has = (id: unknown) => cart.items.some(({ dish_id, name: dish }) => dish_id === id && !isFriendLine(dish));
      // Another kitchen took the place of these dishes, which is a swap too.
      if (args.replace_cart === true && talked) for (const line of lines) if (!isFriendLine(line.name) && !has(line.dish_id)) takenOut.set(line.dish_id, line.quantity);
      // A replacement that went out again is none.
      for (const id of putIn.keys()) if (!has(id)) putIn.delete(id);
      if (swapped && !has(swapped.dish_id)) swapped = null;
      items = cart.item_count;
      lines = cart.items;
      restaurant = cart.restaurant?.restaurant_id;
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
      state.wishes = [];
      emit({ type: 'data-order', data: log.order });
      emit({ type: 'data-cart', id: 'cart', data: EMPTY_CART });
    }
  }

  /** The user decides how many. Sets the quantity that the message names, and is true when a call would only take dishes away again. */
  function takesFewer(args: Record<string, unknown>, added: string[]): boolean {
    if (typeof args.quantity !== 'number' || args.quantity < 1) return false; // 0 removes a dish, as in a swap
    const now = lines.find(({ dish_id }) => dish_id === args.dish_id)?.quantity ?? 0;
    // The number counts for one dish. With more dishes of the user it is not known for which, so nothing is forced.
    if (swapped?.dish_id === args.dish_id && quantity === undefined && args.quantity < swapped!.quantity) return true;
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

  /**
   * One dish of the user went out in this answer and one other comes in: a swap. The new dish then gets the old number, unless the user
   * names another one. A cart from before this chat that is replaced is no swap.
   */
  function numberOfSwap(dish_id: unknown, replaced: Cart['items'] = []): number | undefined {
    const gone = [...takenOut, ...replaced.map((line) => [line.dish_id, line.quantity] as const)].filter(([id, number]) => id !== dish_id && number > 0 && ownBefore.some((line) => line.dish_id === id));
    const others = [...putIn.keys()].filter((id) => id !== dish_id);
    const [number] = gone.map(([, count]) => count);
    if (gone.length !== 1 || others.length || number === undefined) return undefined;
    const { max_price, max_total, max_eta_minutes } = log.state.limits;
    return leavesNumber(withoutKitchens(message), number, [max_price, max_total, max_eta_minutes]) ? number : undefined;
  }
  function keepNumber(args: Record<string, unknown>, added: string[]) {
    const place = catalog.dishes.find(({ id }) => id === args.dish_id)?.restaurant_id;
    const replaces = args.replace_cart === true && talked && place !== restaurant;
    const number = numberOfSwap(args.dish_id, replaces ? lines.filter(({ name }) => !isFriendLine(name)) : []);
    if (number === undefined) return;
    swapped = { dish_id: args.dish_id, quantity: number };
    if ((args.quantity ?? 1) === number) return;
    args.quantity = number;
    added.push('quantity');
  }

  /** "Make it three" names the number the dish shall have. Adding three to the one that is there would make four. */
  function totalNotMore(name: ToolName, given: Record<string, unknown>): [ToolName, Record<string, unknown>] {
    const [line] = lines.filter(({ name: dish }) => !isFriendLine(dish));
    const { dish_id } = renameArguments(name, given);
    const isTotal = name === 'add_to_cart' && quantity !== undefined && ownBefore.length === 1 && ownBefore[0]!.dish_id === dish_id && line?.dish_id === dish_id;
    return isTotal ? ['update_cart_item', { dish_id, quantity }] : [name, given];
  }

  /** The call needs what the user has not answered yet: a dish with that food, any dish if the data has no label for it, or a bill while an amount may be its limit. */
  function meetsOpen(name: ToolName, given: Record<string, unknown>): boolean {
    const { allergens, sums } = log.state.open!;
    const { dish_id } = renameArguments(name, given);
    const dishes = name === 'add_to_cart' ? catalog.dishes.filter(({ id }) => id === dish_id) : name === 'preview_order' ? lines : [];
    return (name === 'preview_order' && sums.length > 0) || (dishes.length > 0 && allergens.some(isUnlabelled)) || dishes.some((dish) => dish.allergens.some((one) => allergens.includes(one)));
  }

  /** For the page, which takes the foods of a call as rules of the user and keeps them. What he was only asked about is none yet. */
  function withoutOpen(args: Record<string, unknown>): Record<string, unknown> {
    const waiting = log.state.open?.allergens ?? [];
    if (!waiting.length || !Array.isArray(args.exclude_allergens)) return args;
    const isOpen = (word: unknown) => { const asked = typeof word === 'string' ? readAsk({ exclude_allergens: [word] }) : null; const found: string[] = [...(asked?.allergens ?? []), ...(asked?.unlabelled_allergies ?? [])]; return found.length > 0 && found.every((one) => waiting.some((food) => food === one)); };
    return { ...args, exclude_allergens: args.exclude_allergens.filter((word) => !isOpen(word)) };
  }

  /** The id of the order that the user means, or the question which one. A model that guesses would cancel somebody's dinner. */
  async function orderToCancel(): Promise<Record<string, unknown> | null> {
    if (cancelled) return { order_id: cancelled };
    const listed = await listOrders(userId);
    const orders = listed.ok ? listed.orders : [];
    const open = openOrders(orders);
    if (!open.length) return {}; // the server says why nothing can be cancelled
    const [meant, ...others] = texts.map((text) => whichOrder(text, orders, before.which_order, saysYes && before.asked));
    if (meant && others.every((other) => other === meant)) return { order_id: meant };
    log.state.which_order = open;
    if (!before.asked) ask(say.which_order(open.map(({ label }) => label)));
    return null;
  }

  async function call(asked: ToolName, wanted: Record<string, unknown>, id: string = crypto.randomUUID()): Promise<Facts> {
    const [name, first] = totalNotMore(asked, wanted);
    if (name === 'cancel_order' && log.question) return refuse('INVALID_INPUT', OPEN_QUESTION);
    if (name === 'cancel_order' && texts.some(refusesCancelling)) return refuse('INVALID_INPUT', KEEP_ORDERS);
    const given = name === 'cancel_order' ? await orderToCancel() : first;
    if (!given) return refuse('INVALID_INPUT', log.question ? OPEN_QUESTION : whichUnclear(log.state.which_order!.map(({ label }) => label)));
    if (CHANGES.includes(name)) {
      const { to_ask, open } = log.state;
      if (open && !log.question && meetsOpen(name, given)) {
        ask(safetyQuestion(open, before.language ?? 'English'));
        log.state.to_ask = to_ask;
      }
      if (to_ask.length && !before.asked && !log.question && name !== 'place_order') {
        ask(say.unlabelled(to_ask));
      }
      if (log.question) return refuse('INVALID_INPUT', OPEN_QUESTION);
      if (onlyAsks && (name === 'add_to_cart' || name === 'update_cart_item')) return refuse('INVALID_INPUT', ONLY_ASKS);
    }
    if (name === 'preview_order' && !await writeForKitchen()) return refuse('INVALID_INPUT', OPEN_QUESTION);
    // The model has no confirmation id, and one that it makes up must not reach the page or the log.
    const { args, added } = tighten(name, name === 'place_order' ? {} : given, log.state, items, wished, sort);
    provenWishes(args);
    if (name === 'update_cart_item' && takesFewer(args, added)) return refuse('INVALID_INPUT', KEEP_QUANTITY);
    if (name === 'add_to_cart') {
      // What the user had in the cart before is no substitute and may come back.
      const isNew = !ownBefore.some(({ dish_id }) => dish_id === args.dish_id);
      if (not_possible.length && isNew) {
        log.state.instead!.push(String(args.dish_id));
        return refuse('INVALID_INPUT', noSubstitute(not_possible, before.asked));
      }
      if (agreed.length && isNew && !agreed.includes(String(args.dish_id))) {
        log.state.instead!.push(String(args.dish_id));
        return refuse('INVALID_INPUT', agreed.includes(UNCLEAR) ? NOT_CLEAR : NOT_AGREED);
      }
      putBack(args, added);
      if (isNew) keepNumber(args, added);
    }
    const facts = await perform(name, args, added, id);
    // The new dish came in before the old one went out, so its number is set now.
    const [[late, count] = []] = putIn;
    if (facts.ok && name === 'update_cart_item' && args.quantity === 0 && late !== undefined && !swapped) {
      const number = numberOfSwap(late);
      if (number !== undefined) swapped = { dish_id: late, quantity: number };
      if (number !== undefined && number !== count) return call('update_cart_item', { dish_id: late, quantity: number });
    }
    return facts;
  }

  /** Sends the call, shows it on the page and learns from the answer. */
  async function perform(name: ToolName, args: Record<string, unknown>, added: string[] = [], id: string = crypto.randomUUID()): Promise<Facts> {
    const step: ChatStep = { tool: name, says: describeCall(name, args), state: 'running', args: withoutOpen(args), added, at: new Date().toISOString() };
    const began = Date.now();
    emit({ type: 'data-step', id, data: step });
    const repeated = name === 'add_to_cart' && justAdded.has(args.dish_id);
    const facts = await (repeated ? send('view_cart', {}) : send(name, args));
    const refusal_code = facts.ok ? undefined : facts.refusal.code;
    emit({ type: 'data-step', id, data: { ...step, state: facts.ok ? 'done' : 'refused', ms: Date.now() - began, ...(facts.ok ? { result: resultOf(name, facts) } : { refusal_code, problem: facts.refusal.message }) } });
    log.tool_calls.push({ name, args, added, ok: facts.ok, ...(refusal_code && { refusal_code }) });
    if (facts.ok && name === 'cancel_order') cancelled = String((facts as { order_id?: unknown }).order_id);
    learn(name, id, facts, args);
    return facts;
  }

  /** A wish that only the model has read counts in the words of the user. What code reads itself, code puts where it belongs. */
  function provenWishes(args: Record<string, unknown>) {
    if (!Array.isArray(args.kitchen_requests)) return;
    const own = args.kitchen_requests.filter((wish): wish is string => typeof wish === 'string' && !readWishes(wish).length && saidBy(wish, texts));
    const now = lines.find(({ dish_id, name }) => dish_id === args.dish_id && !isFriendLine(name))?.kitchen_requests?.map(({ text }) => text) ?? [];
    delete args.kitchen_requests;
    if (own.length && !texts.some(speaksOfHarm)) args.kitchen_requests = [...new Set([...now, ...own])];
  }

  /** The user takes the cheaper dish of the same name that stands on his bill as a note. In with the new one first, so that a refusal takes nothing away. */
  async function takeCheaper({ dish_id, quantity: count, kitchen_requests }: Cart['items'][number], cheaper: string): Promise<Facts> {
    const added = await perform('add_to_cart', { dish_id: cheaper, quantity: count, ...(kitchen_requests && { kitchen_requests: kitchen_requests.map(({ text }) => text) }) });
    return added.ok ? perform('update_cart_item', { dish_id, quantity: 0 }) : added;
  }

  /** Writes the wishes of the user at their dishes. False when it is not clear for which dish, and then he was asked. */
  async function writeForKitchen(): Promise<boolean> {
    const own = lines.filter(({ name }) => !isFriendLine(name));
    if (!own.length) return true;
    const rules = addRules(profile, log.state.bans);
    const wishes = log.state.wishes ?? [];
    const back = texts.flatMap(takesBack);
    const places = wishes.map((wish) => ({ wish, at: dishesOf(wish.said, wish, own) ?? (before.asks_dish ? dishesOf(message, wish, own) ?? own.map(({ dish_id }) => dish_id) : null) }));
    const unclear = places.filter(({ at }) => !at).map(({ wish }) => wish.text);
    // Asked once. Without a clear answer it is written at every dish, and the bill shows that.
    if (unclear.length) {
      ask(say.which_dish(unclear, own.map(({ name }) => name)));
      log.state.asks_dish = true;
      return false;
    }
    log.state.wishes = [];
    for (const { dish_id, quantity, kitchen_requests = [] } of own) {
      const fresh = places.filter(({ at }) => at!.includes(dish_id)).map(({ wish }) => wish);
      // The last word on a thing counts, and what has become a rule in the meantime is no wish any more.
      const kept = kitchen_requests.map(({ text }) => text).filter((text) => {
        const judged = judgeWish(text, rules);
        return judged.ok && !judged.wish.about.some((about) => back.includes(about) || fresh.some((wish) => wish.about === about));
      });
      const wanted = [...kept, ...fresh.map(({ text }) => text)];
      if (isDeepStrictEqual(wanted, kitchen_requests.map(({ text }) => text))) continue;
      const facts = await perform('update_cart_item', { dish_id, quantity, kitchen_requests: wanted });
      if (facts.ok) kitchen.asked.push(...fresh.map(({ text }) => text));
      else kitchen.refused.push(facts.refusal);
    }
    return true;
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
      execute: ({ question, options }) => { if (log.question) return { asked: false, message: OPEN_QUESTION }; ask({ kind: 'clarify', question, options }); return { asked: true }; },
    });
    if (mayChange) set.change_profile = tool({
      description: 'Proposes a change of the user\'s own profile. Only what the newest message itself says. The server asks the user, and saves it after a yes.',
      inputSchema: z.object({
        city: z.string().optional(), address: z.string().max(200).optional(), diet: z.enum(DIETS).optional(), budget: z.number().optional().describe('Rupees'),
        add_foods: z.array(z.string().max(40)).max(20).optional().describe('Foods to avoid from now on'), remove_foods: z.array(z.string().max(40)).max(20).optional().describe('Foods that he may have again'),
      }),
      execute: (given) => {
        const change = log.question ? null : provenChange(given, texts);
        const question = change && askToSave(profile, change, before.language ?? 'English');
        if (!question) return { asked: false, message: 'These values do not stand in the message of the user, or the profile says so already. Nothing was changed. Ask him what he wants to change.' };
        ask(question);
        log.state.profile_ask = { change, about: profile, receipt: before.receipt };
        return { asked: true };
      },
    });
    return set;
  }

  /** The receipt from before once more, with the same id. Nothing about it changes, so a tap on its button still counts. */
  const showAgain = ({ confirmation_id: _secret, second: _asked, ...receipt }: NonNullable<ChatState['receipt']>) => {
    log.receipt = receipt;
    emit({ type: 'data-receipt', id: 'receipt', data: receipt });
  };

  /** The second question once more, with the bill that it belongs to. */
  const askSecond = (receipt: NonNullable<ChatState['receipt']>) => {
    ask(say.second_yes(receipt.receipt.total, receipt.receipt.second_question.reasons));
    showAgain(receipt);
  };

  return { log, call, forModel, kitchen, writeForKitchen, takeCheaper, showAgain, askSecond, close: () => mcp.close() };
}
