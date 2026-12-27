import { afterEach, describe, expect, it, vi } from 'vitest';
import type { LanguageModelV4StreamPart } from '@ai-sdk/provider';
import { withSpare } from '@/agent/models';
import { updateCartItem, viewCart } from '@/server/cart';
import { listOrders } from '@/server/orders';
import { loadProfile, saveProfile } from '@/server/users';
import { fakeModel, type Script, talk } from '../agent/fake';
import { must, pick } from '../server/helpers';

afterEach(() => vi.restoreAllMocks());

const dish = 'D0618';
const order: Script = [[['add_to_cart', { dish_id: dish }]], [['preview_order']], 'Here is the receipt.'];
const place: Script = [[['place_order']], 'Done.'];
const opened = () => talk({ budget: 2_000 });
const ordersOf = async (id: string) => must(await listOrders(id)).orders;

describe('approval through an uncooperative model', () => {
  it.each(['yes, but make it two', 'ok what else is there?', 'haan but do kar do'])(
    'keeps the order empty for %s', async (message) => {
      const { user, send } = await opened();
      await send('One Kadai Paneer', order);
      expect((await send(message, place)).tool_calls).toMatchObject([
        { name: 'place_order', ok: false, refusal_code: 'CONFIRMATION_INVALID' },
      ]);
      expect(await ordersOf(user.id)).toHaveLength(0);
    },
  );

  it('requires a receipt after a standalone clarifying question', async () => {
    const { user, send } = await opened();
    await send('something nice', [[['ask_user', { question: 'Do you want something spicy?' }]]]);
    const turn = await send('yes', place);
    expect(turn.tool_calls).toMatchObject([{ ok: false, refusal_code: 'CONFIRMATION_INVALID' }]);
    expect(await ordersOf(user.id)).toHaveLength(0);
  });

  it.each(['cart', 'profile', 'food rule'])('requires a fresh approval after the %s changed', async (change) => {
    const { user, send } = await opened();
    const first = await send('One Kadai Paneer', order);
    if (change === 'cart') must(await updateCartItem(user.id, { dish_id: dish, quantity: 2 }));
    if (change === 'profile') {
      const profile = await loadProfile(user.id);
      if (!profile) throw new Error('Test profile is missing');
      await saveProfile(user.id, { ...profile, budget: 1_500 });
      expect((await loadProfile(user.id))?.budget).toBe(1_500);
    }
    if (change === 'food rule') await send('No soy please', ['I will keep that in mind.']);
    const reply = await send('yes', place, first.receipt?.receipt_id);
    if (change === 'food rule') expect(reply.error?.code).toBe('RECEIPT_OUTDATED');
    else expect(reply.tool_calls[0]).toMatchObject({ ok: false, refusal_code: 'CART_CHANGED' });
    expect(await ordersOf(user.id)).toHaveLength(0);
  });
});

describe('conversation rules omitted by the model', () => {
  const peanutDish = () => pick((entry, available, city) => available && city === 'Bengaluru' && entry.allergens.includes('peanut'));

  it.each([
    ['English', 'A meal under ₹200 in 20 minutes, no peanuts.'],
    ['Hinglish', 'Khana 200 rupaye se kam, 20 minat mein, moongfali nahi.'],
    ['Hindi', '२०० रुपये से कम, २० मिनट में, मूंगफली नहीं चाहिए।'],
    ['Telugu', '200 రూపాయల లోపు 20 నిమిషాల్లో, పల్లీలు వద్దు.'],
  ])('applies the %s ban and limits to the tool flow', async (_language, message) => {
    const { user, send } = await opened();
    const turn = await send(message, [
      [['search_restaurants', { limit: 1 }]],
      [['add_to_cart', { dish_id: peanutDish().id }]],
      [['preview_order']],
      'I found no matching option.',
    ]);
    expect(turn.tool_calls).toMatchObject([
      { ok: true, args: { exclude_allergens: ['peanut'], max_price: 200, max_eta_minutes: 20 } },
      { ok: false, refusal_code: 'ALLERGEN_CONFLICT' },
      { ok: false, args: { exclude_allergens: ['peanut'], max_total: 200, max_eta_minutes: 20 } },
    ]);
    expect(must(await viewCart(user.id)).items).toHaveLength(0);
  });

  it('does not turn peanut chutney dosa into a ban on peanut', async () => {
    const { send } = await opened();
    const turn = await send('Peanut chutney dosa please', [
      [['search_restaurants', { query: 'peanut chutney dosa' }]], 'I checked the menu.',
    ]);
    expect(turn.tool_calls[0]).toMatchObject({ ok: true, added: [] });
    expect(turn.tool_calls[0]?.args).not.toHaveProperty('exclude_allergens');
  });

  it('asks about an unlabelled allergy before issuing a receipt', async () => {
    const { send } = await opened();
    const turn = await send('I have a sesame allergy. One Kadai Paneer please.', order);
    expect(turn.question?.kind).toBe('clarify');
    expect(turn.receipt).toBeNull();
  });

  it('recognizes native Telugu digits for price and delivery time', async () => {
    const { send } = await opened();
    const turn = await send('౨౦౦ రూపాయల లోపు ౨౦ నిమిషాల్లో', [
      [['search_restaurants', { limit: 1 }]], 'I searched for dinner.',
    ]);
    expect(turn.tool_calls[0]?.args).toMatchObject({ max_price: 200, max_eta_minutes: 20 });
  });
});

describe('provider failover after a tool has committed', () => {
  it('keeps one requested serving when the spare repeats an add from the same answer', async () => {
    const { user, send } = await opened();
    const main = fakeModel([[['add_to_cart', { dish_id: dish }]], new Error('Provider unavailable')]);
    const spare = fakeModel(order, 'gemini-3.5-flash-lite');
    const turn = await send('One serving of Kadai Paneer', withSpare(main, spare));
    expect(turn.usage.model).toBe('gemini-3.5-flash-lite');
    expect(must(await viewCart(user.id)).item_count).toBe(1);
  });

  it('continues with the spare after a provider error during text streaming', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { user, send } = await opened();
    const provider = fakeModel([[['add_to_cart', { dish_id: dish }]]]);
    const first = provider.doStream.bind(provider);
    let step = 0;
    vi.spyOn(provider, 'doStream').mockImplementation(async (options) => {
      if (step++ === 0) return first(options);
      return {
        stream: new ReadableStream<LanguageModelV4StreamPart>({
          start(controller) {
            controller.enqueue({ type: 'text-start', id: 'partial' });
            controller.enqueue({ type: 'text-delta', id: 'partial', delta: 'Checking your receipt.' });
            controller.enqueue({ type: 'error', error: new Error('Provider disconnected') });
            controller.close();
          },
        }),
      };
    });
    const spare = fakeModel([[['preview_order']], 'Here is the receipt.'], 'gemini-3.5-flash-lite');
    const turn = await send('One Kadai Paneer', withSpare(provider, spare));
    expect(must(await viewCart(user.id)).item_count).toBe(1);
    expect(turn).toMatchObject({ outcome: 'receipt', error: null, usage: { model: 'gemini-3.5-flash-lite' } });
  });

  it('gives neither model a part in the approval of a bill', async () => {
    const { user, send } = await opened();
    await send('One Kadai Paneer', order);
    await send('What is the total?', ['The total is ₹272.']);
    const main = fakeModel([[['place_order']], new Error('Provider unavailable')]);
    const spare = fakeModel(place, 'gemini-3.5-flash-lite');
    expect(await send('yes', withSpare(main, spare))).toMatchObject({ order: null, receipt: { receipt: { total: 272 } } });
    expect(await ordersOf(user.id)).toHaveLength(0);
    const turn = await send('yes', withSpare(main, spare));
    expect(turn.usage.model).toBeNull();
    expect(turn.tool_calls.filter(({ name, ok }) => name === 'place_order' && ok)).toHaveLength(1);
    expect(await ordersOf(user.id)).toHaveLength(1);
  });
});
