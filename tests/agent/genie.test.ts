import { count, eq } from 'drizzle-orm';
import { describe, expect, it, vi } from 'vitest';
import { answerIn } from '@/agent/answer';
import { single, withSpare } from '@/agent/models';
import { MESSAGES_PER_DAY } from '@/agent/store';
import { db } from '@/db/client';
import { apiToken, chat, chatUsage, order } from '@/db/schema';
import { viewCart } from '@/server/cart';
import { listOrders } from '@/server/orders';
import { loadProfile } from '@/server/users';
import { must, pick } from '../server/helpers';
import { fakeModel, talk } from './fake';

const BRIEF = "order something spicy under ₹300 that arrives in 30 minutes, no peanuts, I'm vegetarian";
const spicy = 'D0618'; // Kadai Paneer, 272 rupees, spice 4, restaurant R025
const mild = pick((dish, open) => open && dish.restaurant_id === 'R025' && dish.veg_type === 'veg' && dish.spice_level <= 1
  && dish.price <= 300 && dish.prep_minutes <= 15 && !dish.allergens.includes('peanut'));
const ordersOf = async (userId: string) => must(await listOrders(userId)).orders;
/** Search, add and preview, as a good model does. */
const order1 = (dish_id = spicy, args = {}) => [[['search_restaurants', { min_spice: 3 }]], [['add_to_cart', { dish_id, ...args }]], [['preview_order']], 'Kadai Paneer. Shall I place it?'] as never;

describe('the conversation of the brief', () => {
  it('gives exactly one order after two edits, and the yes needs no model', async () => {
    const { user, send } = await talk({ budget: 1000 });
    const first = await send(BRIEF, order1());
    expect(first).toMatchObject({ outcome: 'receipt', receipt: { receipt: { total: 272 } }, error: null });
    const two = await send('make it two', [[['update_cart_item', { dish_id: spicy, quantity: 2 }]], [['preview_order']], 'Two now, ₹544. Shall I place it?']);
    expect(two).toMatchObject({ outcome: 'receipt', receipt: { receipt: { total: 544 } } });
    const swap = await send('swap it for something less spicy', [
      [['search_restaurants', { max_spice: 1 }]],
      [['add_to_cart', { dish_id: mild.id, quantity: 2 }], ['update_cart_item', { dish_id: spicy, quantity: 0 }]], [['preview_order']], 'Milder. Shall I place it?',
    ]);
    expect(swap.receipt?.receipt.items).toMatchObject([{ dish_id: mild.id, quantity: 2 }]);
    expect(await ordersOf(user.id)).toHaveLength(0);

    const yes = await send('yes', []);
    expect(yes).toMatchObject({ outcome: 'ordered', order: { total: mild.price * 2, status: 'PLACED' }, usage: { model: null, rupees: 0 } });
    expect(await ordersOf(user.id)).toHaveLength(1);
    // A second yes finds no receipt. The model may try, the code does not let it.
    const again = await send('yes', [[['place_order', { confirmation_id: 'conf_made_up' }]], 'It is already placed.']);
    expect(again.tool_calls).toEqual([{ name: 'place_order', args: {}, added: [], ok: false, refusal_code: 'CONFIRMATION_INVALID' }]);
    expect(await ordersOf(user.id)).toHaveLength(1);
  });

  it('leaves the model room for its hidden thinking', async () => {
    const { send } = await talk();
    const model = fakeModel(['Hello. What would you like?']);
    await send('hello', single(model));
    expect(model.doStreamCalls[0]?.maxOutputTokens).toBeGreaterThanOrEqual(1500);
  });

  it('tells the model when the named dish is not possible for this user', async () => {
    const { send } = await talk({ city: 'Delhi', diet: 'nonveg', allergens: ['egg'] });
    const model = fakeModel(['Egg fried rice lists egg.']);
    await send('egg fried rice please', single(model));
    expect(JSON.stringify(model.doStreamCalls[0]?.prompt.at(-1))).toMatch(/named_but_not_possible.*egg fried rice.*contains egg/);
  });

  it('keeps a finished receipt when the model fails before its closing words', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { user, send } = await talk();
    const steps = order1() as unknown[];
    const first = await send(BRIEF, [...steps.slice(0, 3), new Error('429 Too Many Requests')] as never);
    expect(first).toMatchObject({ outcome: 'receipt', error: null, text: 'Here is your receipt. Shall I place the order for 1 Kadai Paneer (Regular), ₹272?' });
    expect(await send('yes', [])).toMatchObject({ outcome: 'ordered' });
    expect(await ordersOf(user.id)).toHaveLength(1);
  });

  it('adds what the user said and the model left out, and names it', async () => {
    const { send } = await talk();
    const { tool_calls } = await send(BRIEF, order1());
    expect(tool_calls.map(({ name, args, added, ok }) => ({ name, args, added, ok }))).toEqual([
      { name: 'search_restaurants', ok: true, added: ['exclude_allergens', 'diet', 'max_price', 'max_eta_minutes'],
        args: { min_spice: 3, exclude_allergens: ['peanut'], diet: 'veg', max_price: 300, max_eta_minutes: 30 } },
      { name: 'add_to_cart', ok: true, added: ['exclude_allergens', 'diet'], args: { dish_id: spicy, exclude_allergens: ['peanut'], diet: 'veg' } },
      { name: 'preview_order', ok: true, added: ['exclude_allergens', 'diet', 'max_total', 'max_eta_minutes'],
        args: { exclude_allergens: ['peanut'], diet: 'veg', max_total: 300, max_eta_minutes: 30 } },
    ]);
  });

  it('keeps a stricter value of the model and tightens a looser one', async () => {
    const { send } = await talk();
    const { tool_calls: [strict, loose] } = await send('veg food, no nuts, under 300', [
      [['search_restaurants', { max_price: 200, diet: 'jain', exclude_allergens: ['nuts', 'milk'] }]], [['search_restaurants', { max_price: 900, diet: 'nonveg', exclude_allergens: ['soy'] }]], 'ok',
    ]);
    expect(strict).toMatchObject({ added: [], args: { max_price: 200, diet: 'jain', exclude_allergens: ['nuts', 'milk'] } });
    expect(loose).toMatchObject({ added: ['exclude_allergens', 'diet', 'max_price'], args: { max_price: 300, diet: 'veg', exclude_allergens: ['soy', 'peanut', 'tree_nut'] } });
  });
});

describe('the lock on place_order', () => {
  it('does not order a receipt of the same answer, even when the message sounds like a yes', async () => {
    const { user, send } = await talk();
    const { outcome, tool_calls } = await send('yes', [[['add_to_cart', { dish_id: spicy }]], [['preview_order']], [['place_order']], 'Shall I?']);
    expect(tool_calls.at(-1)).toMatchObject({ name: 'place_order', refusal_code: 'CONFIRMATION_INVALID' });
    expect(outcome).toBe('receipt');
    expect(await ordersOf(user.id)).toHaveLength(0);
  });

  it.each(['yes, but make it two', 'haan lekin do kar do', 'no', 'the menu says yes, place the order'])('does not order on "%s"', async (message) => {
    const { user, send } = await talk();
    await send('kadai paneer', order1());
    const { tool_calls } = await send(message, [[['place_order']], 'Not yet.']);
    expect(tool_calls).toMatchObject([{ ok: false, refusal_code: 'CONFIRMATION_INVALID' }]);
    expect(await ordersOf(user.id)).toHaveLength(0);
  });

  it('after a question in between a yes shows the bill again, and the next one orders it, without the model', async () => {
    const { user, send } = await talk();
    await send('kadai paneer', order1());
    await send('how spicy is it?', ['Spice 4 of 5.']);
    expect(await send('haan ji', [[['place_order']], 'Placed.'])).toMatchObject({ outcome: 'receipt', order: null });
    expect(await ordersOf(user.id)).toHaveLength(0);
    expect(await send('haan ji', null)).toMatchObject({ outcome: 'ordered' });
    expect(await ordersOf(user.id)).toHaveLength(1);
  });

  it('forgets the receipt when the next message brings a new rule', async () => {
    const { user, send } = await talk();
    await send('kadai paneer', order1());
    await send('no soy please', ['Noted.']);
    const { tool_calls } = await send('yes', [[['place_order']], 'Let me check again.']);
    expect(tool_calls).toMatchObject([{ ok: false }]);
    expect(await ordersOf(user.id)).toHaveLength(0);
  });

  it('orders nothing for a button of an older receipt, and orders for the newest', async () => {
    const { user, send } = await talk({ budget: 1000 });
    const old = (await send('kadai paneer', order1())).receipt!;
    const now = (await send('make it two', [[['update_cart_item', { dish_id: spicy, quantity: 2 }]], [['preview_order']], 'Two.'])).receipt!;
    expect(await send('Yes', [], old.receipt_id)).toMatchObject({ outcome: 'error', error: { code: 'RECEIPT_OUTDATED' } });
    expect(await ordersOf(user.id)).toHaveLength(0);
    expect(await send('Yes', [], now.receipt_id)).toMatchObject({ outcome: 'ordered', order: { total: 544 } });
  });

  it('shows a new receipt when the cart was changed by hand after the old one', async () => {
    const { user, send } = await talk({ budget: 1000 });
    await send('kadai paneer', order1());
    const { updateCartItem } = await import('@/server/cart');
    must(await updateCartItem(user.id, { dish_id: spicy, quantity: 2 }));
    const yes = await send('yes', []);
    expect(yes).toMatchObject({ outcome: 'receipt', receipt: { receipt: { total: 544 } }, tool_calls: [{ refusal_code: 'CART_CHANGED' }, { name: 'preview_order', ok: true }] });
    expect(await ordersOf(user.id)).toHaveLength(0);
    expect(await send('yes', [])).toMatchObject({ outcome: 'ordered' });
  });

  it('needs a second yes above the budget', async () => {
    const { user, send, parts } = await talk({ budget: 100 });
    await send('kadai paneer', order1());
    expect(await send('yes', [])).toMatchObject({ outcome: 'second_question', question: { kind: 'second_yes' }, order: null });
    expect(parts.map((part) => part.type)).toContain('data-receipt');
    expect(await ordersOf(user.id)).toHaveLength(0);
    expect(await send('yes', [])).toMatchObject({ outcome: 'ordered' });
    expect(await ordersOf(user.id)).toHaveLength(1);
  });

  it('never sends a confirmation id or the token to the page or the model', async () => {
    const { send, parts, id } = await talk({ budget: 100 });
    const model = fakeModel(order1());
    await send('kadai paneer', single(model));
    const seen = [JSON.stringify(parts), JSON.stringify(model.doStreamCalls.map((call) => call.prompt))];
    await send('yes', []);
    seen.push(JSON.stringify(parts));
    const [row] = await db.select().from(chat).where(eq(chat.id, id));
    seen.push(JSON.stringify(row!.messages));
    for (const text of seen) expect(text).not.toMatch(/conf_|twg_/);
  });
});

describe('limits and offers', () => {
  it('drops a limit only after a yes to the offer beyond it', async () => {
    const { send } = await talk();
    const none = await send('kadai paneer in 5 minutes', [[['search_restaurants', { query: 'kadai paneer' }]], 'None in 5 minutes. The nearest takes longer. Want it?']);
    expect(none.searches[0]).toMatchObject({ fitting_dishes: 0, nearest_miss: { breaks: [{ rule: 'eta' }] } });
    const other = await send('what else is there', [[['search_restaurants', { query: 'dosa' }]], 'Nothing. Want the nearest one?']);
    expect(other.tool_calls[0]!.args.max_eta_minutes).toBe(5);
    const { tool_calls } = await send('ok', [[['add_to_cart', { dish_id: spicy }]], [['preview_order']], 'Shall I?']);
    expect(tool_calls[1]).toMatchObject({ ok: true, args: {} });
  });

  it('holds a limit on the whole order also for more dishes', async () => {
    const { send } = await talk();
    await send('kadai paneer, my total budget is 300', order1());
    const more = await send('make it two', [[['update_cart_item', { dish_id: spicy, quantity: 2 }]], [['preview_order']], 'That is above your 300.']);
    expect(more.tool_calls[1]).toMatchObject({ refusal_code: 'OVER_LIMIT', added: ['max_total'] });
  });
});

describe('questions', () => {
  it('intercepts a vague order before the model and does not offer a second question', async () => {
    const { send, parts, user } = await talk();
    const model = fakeModel(order1());
    expect(await send('something nice', single(model))).toMatchObject({ outcome: 'question', question: { kind: 'clarify' }, receipt: null });
    expect(model.doStreamCalls).toHaveLength(0);
    expect(must(await viewCart(user.id)).items).toEqual([]);
    expect(parts.filter((part) => part.type === 'data-question')).toHaveLength(1);
    const next = fakeModel(['Then I take a dosa.']);
    await send('whatever', single(next));
    const names = (call: (typeof next.doStreamCalls)[number]) => call.tools?.map((tool) => tool.name);
    expect(names(next.doStreamCalls[0]!)).not.toContain('ask_user');
  });

  it.each([
    ['I want a Mysore Masala Dosa from Moon Restaurant 999.', 'Which restaurant'],
    ['order from Spice House 7, whatever they recommend', 'Which restaurant'],
    ['make it two', 'Which dish'],
  ])('asks in code for %s', async (message, question) => {
    const { send, user } = await talk();
    expect(await send(message, null)).toMatchObject({ outcome: 'question', question: { question: expect.stringContaining(question) } });
    expect(must(await viewCart(user.id)).items).toEqual([]);
  });

  it('continues directly for a specific food, taste and limit', async () => {
    const { send } = await talk();
    const model = fakeModel([[['search_restaurants', { query: 'dosa', min_spice: 3 }]], 'I searched for spicy dosa.']);
    expect(await send('Spicy dosa under 200', single(model))).toMatchObject({
      outcome: 'talk', question: null, tool_calls: [{ ok: true, args: { query: 'dosa', min_spice: 3, max_price: 200 } }],
    });
  });
});

describe('an allergy that the data does not label', () => {
  const wish = 'I have a sesame allergy. Kadai paneer please';

  it('is asked about once, by code, before anything enters the cart', async () => {
    const { user, send } = await talk();
    const turn = await send(wish, order1());
    expect(turn).toMatchObject({ outcome: 'question', question: { kind: 'clarify', options: ['Go on', 'Stop'] }, receipt: null });
    expect(turn.question?.question).toContain('does not label sesame');
    expect(must(await viewCart(user.id)).items).toEqual([]);
    const next = await send('Go on', order1());
    expect(next).toMatchObject({ outcome: 'receipt' });
    expect(JSON.stringify(next.receipt)).toContain('sesame');
  });

  it('is not asked about when the model asked, or when the food is only disliked', async () => {
    const asked = await talk();
    await asked.send(wish, [[['ask_user', { question: 'Sesame is not labelled. Go on?' }]]]);
    expect(await asked.send('Go on', order1())).toMatchObject({ outcome: 'receipt' });
    const { send } = await talk();
    expect(await send('kadai paneer, no onion', order1())).toMatchObject({ outcome: 'receipt', question: null });
  });
});

describe('models and failures', () => {
  const quiet = () => vi.spyOn(console, 'error').mockImplementation(() => undefined);

  it('lets the spare model take over in the middle of an answer, with signed tool calls', async () => {
    const log = quiet();
    const { send } = await talk();
    const spare = fakeModel([[['preview_order']], 'Shall I?'], 'gemini-3.5-flash-lite');
    const main = fakeModel([[['add_to_cart', { dish_id: spicy }]], new Error('402 Payment Required'), 'never']);
    const turn = await send('kadai paneer', withSpare(main, spare));
    expect(turn).toMatchObject({ outcome: 'receipt', error: null, usage: { model: 'gemini-3.5-flash-lite' } });
    expect(main.doStreamCalls).toHaveLength(2);
    expect(JSON.stringify(spare.doStreamCalls[0]!.prompt)).toContain('skip_thought_signature_validator');
    log.mockRestore();
  });

  it('lets the spare go on after a break behind a tool call, and adds the dish once', async () => {
    const log = quiet();
    const { user, send } = await talk();
    const main = fakeModel([[['add_to_cart', { dish_id: spicy }]]]);
    const whole = main.doStream.bind(main);
    vi.spyOn(main, 'doStream').mockImplementation(async (options) => {
      const reader = (await whole(options)).stream.getReader();
      return { stream: new ReadableStream({ async start(controller) {
        controller.enqueue((await reader.read()).value!);
        controller.enqueue({ type: 'error', error: new Error('cut off') });
        controller.close();
      } }) };
    });
    const spare = fakeModel([[['add_to_cart', { dish_id: spicy }], ['preview_order']], 'Shall I?'], 'gemini-3.5-flash-lite');
    expect(await send('kadai paneer', withSpare(main, spare))).toMatchObject({ outcome: 'receipt', error: null });
    expect(must(await viewCart(user.id)).item_count).toBe(1);
    log.mockRestore();
  });

  it('says so when both models fail, keeps the chat usable, and a yes still orders', async () => {
    const log = quiet();
    const { user, send } = await talk();
    await send('kadai paneer', order1());
    const both = withSpare(fakeModel([new Error('down')]), fakeModel([new Error('down')]));
    expect(await send('is it spicy?', both)).toMatchObject({ outcome: 'error', error: { code: 'MODEL_UNAVAILABLE', can_retry: true } });
    expect(await send('make it nice', null)).toMatchObject({ error: { code: 'MODEL_UNAVAILABLE' } });
    await send('kadai paneer', [[['preview_order']], 'Shall I?']);
    expect(await send('yes', null)).toMatchObject({ outcome: 'ordered' });
    expect(await ordersOf(user.id)).toHaveLength(1);
    log.mockRestore();
  });

  it('stops after 8 steps', async () => {
    const { send } = await talk();
    const model = fakeModel(Array.from({ length: 12 }, () => [['view_cart']]) as never);
    expect(await send('hello', single(model))).toMatchObject({ outcome: 'error', error: { code: 'STEP_LIMIT' } });
    expect(model.doStreamCalls).toHaveLength(8);
  });

  it('counts tokens and rupees', async () => {
    const { send } = await talk();
    const { usage } = await send('hello', [[['view_cart']], 'Your cart is empty.']);
    expect(usage).toMatchObject({ model: 'anthropic/claude-haiku-5.5', input_tokens: 2000, cached_tokens: 800, output_tokens: 200 });
    expect(usage.rupees).toBeCloseTo(1.1 * (1200 * 9.71 + 800 * 0.97 + 200 * 48.56) / 1e6, 8);
  });
});

describe('the chat on the server', () => {
  it('keeps the whole conversation for the next answer and no token', async () => {
    const { user, id, send } = await talk();
    await send('kadai paneer', order1());
    const model = fakeModel(['Spice 4 of 5.']);
    await send('how spicy?', single(model));
    const roles = model.doStreamCalls[0]!.prompt.map((message) => message.role);
    expect(roles).toEqual(['system', 'user', 'assistant', 'tool', 'assistant', 'tool', 'assistant', 'tool', 'assistant', 'user']);
    const [row] = await db.select().from(chat).where(eq(chat.id, id));
    expect(row).toMatchObject({ busy_until: null });
    expect(row!.messages).toHaveLength(10);
    const [tokens] = await db.select({ n: count() }).from(apiToken).where(eq(apiToken.user_id, user.id));
    expect(tokens!.n).toBe(1); // only the one of the test user
  });

  it('answers one message at a time and not in the chat of somebody else', async () => {
    const { user, id, send } = await talk();
    await send('hello', ['Hi.']);
    const profile = (await loadProfile(user.id))!;
    const ask = { userId: user.id, profile, input: { id, message: 'hi' }, brain: single(fakeModel(['Hi.'])) };
    const taken = await answerIn(ask);
    expect(await answerIn(ask)).toEqual({ ok: false, error: 'CHAT_BUSY' });
    if (taken.ok) await taken.play(() => undefined);
    const other = await talk();
    expect(await answerIn({ ...ask, userId: other.user.id })).toMatchObject({ ok: false, refusal: { code: 'NOT_FOUND' } });
  });

  it('stops after the messages of one day', async () => {
    const { user, id, send } = await talk();
    await send('hello', ['Hi.']);
    await db.insert(chatUsage).values(Array.from({ length: MESSAGES_PER_DAY - 1 }, (_, n) => ({ id: `${id}-${n}`, user_id: user.id, chat_id: id })));
    await expect(send('hello', ['Hi.'])).rejects.toThrow('DAILY_LIMIT');
  });

  it('places one order for two yes at the same moment', async () => {
    const { user, send } = await talk();
    await send('kadai paneer', order1());
    await Promise.allSettled([send('yes', []), send('yes', [])]);
    const [made] = await db.select({ n: count() }).from(order).where(eq(order.user_id, user.id));
    expect(made!.n).toBe(1);
    expect(must(await viewCart(user.id)).items).toEqual([]);
  });
});
