import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { chatUsage } from '@/db/schema';
import { db } from '@/db/client';
import { eq } from 'drizzle-orm';
import { openChat } from '@/agent/store';
import { messageSchema } from '@/voice/input';
import { readBoth } from '@/voice/rules';
import { isClearYes } from '@/agent/clear-yes';
import { viewCart } from '@/server/cart';
import { must, newUser } from '../server/helpers';
import { bill, DISH, speak } from './helper';
import { MESSAGES } from './messages';

const both = (message: string, heard: string) => readBoth(message, heard);

describe('rules come from both texts, and the stricter one holds', () => {
  it.each([
    ['only heard', 'I want a dosa.', 'a dosa, and uh no peanuts please', ['peanut'], {}],
    ['only cleaned', 'A dosa, no peanut.', 'a dosa', ['peanut'], {}],
    ['a lower price was heard', 'A dosa under 300 rupees.', 'a dosa under 200 rupees', [], { max_price: 200, max_total: 200 }],
    ['a lower price is in the cleaned one', 'A dosa under 200 rupees.', 'a dosa under 300 rupees', [], { max_price: 200, max_total: 200 }],
    ['a time that was left out', 'A dosa.', 'a dosa in 30 minutes', [], { max_eta_minutes: 30 }],
    ['an allergy that was left out', 'A dosa.', 'a dosa, I am allergic to dairy', ['dairy'], {}],
  ])('%s', (_, message, heard, foods, limits) => {
    const read = both(message, heard);
    expect(read.bans?.allergens ?? []).toEqual(foods);
    expect(read.limits).toEqual(limits);
  });
  it.each([
    ['no onion ... actually onion is fine but no peanut', 'No peanut, onion is fine.', ['peanut'], []],
    ['pyaaz nahi, nahi nahi pyaaz chalega, moongfali nahi', 'Moongfali nahi, pyaaz chalega.', ['peanut'], []],
    ['onion is fine, no wait, no onion', 'No onion.', [], ['onion']],
    ['I am allergic to dairy, well dairy is fine', 'Something without dairy.', ['dairy'], []],
  ])('what he took back himself: %s', (heard, message, labelled, others) => {
    const { bans } = both(message, heard);
    expect([bans?.allergens ?? [], bans?.unlabelled_allergies ?? []]).toEqual([labelled, others]);
  });
  it('only his own words take a rule back, not those of the voice model', () => {
    expect(both('Peanuts are fine.', 'no peanuts').bans?.allergens).toEqual(['peanut']);
  });

  it('Genie names aloud what the cleaned sentence left out, and the search obeys it', async () => {
    const { say } = await speak();
    const turn = await say('I want kadai paneer.', { heard: 'kadai paneer, no peanuts, under 400 rupees', script: [[['search_restaurants', { query: 'kadai paneer' }]], 'Found some.'] });
    expect(turn.tool_calls[0]!.args).toMatchObject({ exclude_allergens: ['peanut'], max_price: 400 });
    expect(turn.say!.text).toBe('I also heard no peanut and at most ₹400, and I keep to that. Found some.');
  });
  it('says nothing about it when both texts have it', async () => {
    const { say } = await speak();
    expect((await say('Kadai paneer, no peanuts.', { heard: 'kadai paneer no peanuts', script: ['Found some.'] })).say).toEqual({ text: 'Found some.' });
  });
  it('a limit is lifted only when both texts lift it', async () => {
    const { say, stateOf } = await speak();
    await say('Dosa under 200 rupees', { script: ['Here.'] });
    await say('Money is no problem.', { heard: 'mm money', script: ['Here.'] });
    expect((await stateOf()).limits.max_price).toBe(200);
    await say('Price does not matter.', { script: ['Here.'] });
    expect((await stateOf()).limits.max_price).toBeUndefined();
  });
});

it('a typed message has nothing to read aloud, and keeps no reading', async () => {
  const { say, stateOf } = await speak();
  await say('kadai paneer', { script: bill() });
  expect((await stateOf()).aloud).toBeDefined();
  expect((await say('how spicy is it?', { heard: null, script: ['Spice 4 of 5.'] })).say).toBeUndefined();
  expect((await stateOf()).aloud).toBeUndefined();
});

describe('the body of a spoken message', () => {
  const body = { id: randomUUID(), message: 'Yes', spoken: true };
  it('takes no tap together with speech', () => {
    expect(messageSchema.safeParse({ ...body, heard: 'yes', live: true }).success).toBe(true);
    expect(messageSchema.safeParse({ ...body, live: true }).success).toBe(false);
    expect(messageSchema.safeParse({ ...body, heard: 'yes', receipt_id: 'x' }).success).toBe(false);
    expect(messageSchema.safeParse({ ...body, more: 1 }).success).toBe(false);
  });
});

it('a message that the browser sends twice by itself counts and runs once', async () => {
  const { id } = await newUser();
  const [chat, message] = [randomUUID(), randomUUID()];
  expect(await openChat(id, chat, message)).toMatchObject({ ok: true });
  expect(await openChat(id, chat, message)).toEqual({ ok: false, error: 'CHAT_BUSY', copy: true });
  expect(await openChat(id, chat, randomUUID())).toEqual({ ok: false, error: 'CHAT_BUSY' });
  expect(await db.select().from(chatUsage).where(eq(chatUsage.user_id, id))).toHaveLength(1);
});

describe('the 40 spoken messages of voice:check', () => {
  it('are ten in each language', () => {
    expect(Object.values(Object.groupBy(MESSAGES, ({ language }) => language)).map((all) => all.length)).toEqual([10, 10, 10, 10]);
  });
  // The model may leave a food out. Code reads it from what was heard, whatever the model wrote.
  it.each(MESSAGES)('$heard: every food to avoid holds without the model, and only a whole yes is a yes', ({ heard, foods = [], yes = false }) => {
    const { bans } = readBoth('', heard);
    expect([...bans?.allergens ?? [], ...bans?.unlabelled_allergies ?? []].sort()).toEqual([...foods].sort());
    expect(isClearYes(heard)).toBe(yes);
  });
});

it.each(['moongfali bilkul nahi', 'मूंगफली बिल्कुल नहीं', 'palli asalu vaddu', 'పల్లీలు అసలు వద్దు'])('spoken: "%s" is a rule', (heard) => {
  expect(readBoth('Kuch bhi.', heard).bans?.allergens).toEqual(['peanut']);
});

it('"no peanuts okay" takes nothing back, whatever the model leaves out', () => {
  for (const heard of ['no peanuts okay give me a dosa', 'bina peanuts theek hai', 'no peanuts please no peanuts okay']) expect(readBoth('Give me a dosa.', heard).bans?.allergens, heard).toEqual(['peanut']);
  expect(readBoth('Onion is fine.', 'no onion actually onion is fine').bans).toBeNull();
});

describe('what only the model wrote never loosens a limit', () => {
  const chat = async () => {
    const talk = await speak();
    await talk.say('Something spicy under ₹300 in 30 minutes', { script: ['Here.'] });
    return talk;
  };
  it('a limit is not lifted without a transcript', async () => {
    const { say, stateOf } = await chat();
    await say('Any price is fine, no limit.', { heard: '', script: ['All right.'] });
    expect((await stateOf()).limits).toMatchObject({ max_price: 300, max_eta_minutes: 30 });
  });
  it('a number that was not heard raises nothing, and a lower one holds', async () => {
    const { say, stateOf } = await chat();
    await say('Keep it under ₹500 and within 60 minutes.', { heard: 'keep it under that', script: ['All right.'] });
    expect((await stateOf()).limits).toMatchObject({ max_price: 300, max_eta_minutes: 30 });
    await say('Keep it under ₹200.', { heard: 'under two hundred', script: ['All right.'] });
    expect((await stateOf()).limits).toMatchObject({ max_price: 200 });
    await say('Under ₹400 is fine.', { heard: 'under ₹400 is fine', script: ['All right.'] });
    expect((await stateOf()).limits).toMatchObject({ max_price: 400 });
  });
});

it('a yes to an offered dish allows only that dish, also when just one of the texts is a yes', async () => {
  const { user, say, change } = await speak();
  await say('hello', { script: ['Hello.'] });
  await change({ instead: ['D0606'] });
  await say('Yes.', { heard: 'yas', script: [[['add_to_cart', { dish_id: DISH }]], 'Added.'] });
  expect(must(await viewCart(user.id)).items).toEqual([]);
});
