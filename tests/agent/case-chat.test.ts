import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { db } from '@/db/client';
import { order } from '@/db/schema';
import { addToCart } from '@/server/cart';
import { placeOrder, previewOrder } from '@/server/checkout';
import { listOrderCases } from '@/server/order-cases';
import { must, pick } from '../server/helpers';
import { talk } from './fake';

const dish = pick((one, open, city) => open && city === 'Bengaluru' && one.veg_type === 'veg' && !one.allergens.includes('peanut') && one.price < 400);
const other = pick((one) => one.restaurant_id === dish.restaurant_id && one.veg_type === 'veg' && one.price < 400 && !one.name.split(' ').some((word) => dish.name.includes(word)));

/** An order that was delivered `minutes` ago. */
async function delivered(userId: string, dishes: string[], minutes = 10) {
  for (const dish_id of dishes) must(await addToCart(userId, { dish_id, quantity: 1, replace_cart: false }));
  const placed = must(await placeOrder(userId, must(await previewOrder(userId, {})).confirmation_id));
  await db.update(order).set({ placed_at: new Date(Date.now() - (minutes + 4) * 60_000) }).where(eq(order.id, placed.order_id));
  return placed.order_id;
}
const cases = async (userId: string, orderId: string) => must(await listOrderCases(userId, orderId)).cases;

describe('a report in the chat', () => {
  it.each([
    [`The ${dish.name} was missing`, /, missing, order of \d+:\d\d [ap]m\. Right\?$/, 'yes'], [`${dish.name} nahi aaya`, /nahi aaya, .* ka order\. Sahi hai\?$/, 'haan'],
    [`${dish.name} नहीं आया`, /नहीं आया, .* का ऑर्डर। सही है\?$/, 'हाँ'], [`${dish.name} రాలేదు`, /రాలేదు, .* ఆర్డర్\. సరేనా\?$/, 'అవును'],
  ])('"%s" is asked back, filed after a yes, and the decision is said word for word', async (message, question, yes) => {
    const { user, send } = await talk();
    const id = await delivered(user.id, [dish.id, other.id]);
    const asked = await send(message, null);
    expect(asked).toMatchObject({ outcome: 'question', usage: { model: null }, question: { options: { length: 2 } } });
    expect(asked.question!.question).toMatch(question);
    expect(asked.question!.question).toContain(dish.name);
    expect(await cases(user.id, id)).toEqual([]);
    const done = await send(yes, null);
    const [made, ...more] = await cases(user.id, id);
    expect(more).toEqual([]);
    expect(made).toMatchObject({ kind: 'missing', dish: dish.name, quantity: 1, rule: 1, amount: dish.price, words: message });
    expect(done.text.startsWith(made!.says)).toBe(true);
    expect(done).toMatchObject({ outcome: 'talk', order: null, receipt: null });
  });
  it('the button does the same, and "I disagree" passes it to a person', async () => {
    const { user, send } = await talk();
    const id = await delivered(user.id, [dish.id]);
    await send('something was missing', null);
    await send('Yes, report it', null);
    await send('I disagree', null);
    expect(await cases(user.id, id)).toMatchObject([{ result: 'with_a_person', disagreed_at: expect.any(String) }]);
  });
  it.each(['No', 'no', 'nahi', 'make me something spicy'])('"%s" files nothing, and a later yes does not either', async (message) => {
    const { user, send } = await talk();
    const id = await delivered(user.id, [dish.id]);
    await send(`The ${dish.name} was missing`, null);
    await send(message, ['All right.']);
    await send('yes', ['Hm.']);
    expect(await cases(user.id, id)).toEqual([]);
  });
  it('asks which dish, with buttons, and then asks back', async () => {
    const { user, send } = await talk();
    const id = await delivered(user.id, [dish.id, other.id]);
    const which = await send('something was missing', null);
    expect(which.question).toMatchObject({ question: 'Which dish do you mean?', options: [dish.name, other.name] });
    const asked = await send(other.name, null);
    expect(asked.question!.question).toContain(`${other.name}, missing`);
    await send('yes', null);
    expect(await cases(user.id, id)).toMatchObject([{ dish: other.name, amount: other.price }]);
  });
  it('asks which order when two can be meant', async () => {
    const { user, send } = await talk();
    await delivered(user.id, [dish.id], 60);
    const newer = await delivered(user.id, [dish.id], 10);
    const which = await send('the food came late', null);
    expect(which.question!.options).toHaveLength(2);
    await send(which.question!.options[0]!, null);
    await send('yes', null);
    expect(await cases(user.id, newer)).toMatchObject([{ kind: 'late', rule: 6 }]);
  });
  it.each([['I feel sick after eating it', /^If you feel unwell or have a reaction, call 112 or a doctor first\./], ['ulti ho rahi hai', /^Agar tabiyat kharab .* 112/], ['उल्टी हो रही है', /^अगर तबीयत .*112/], ['వాంతులు అవుతున్నాయి', /^మీకు ఒంట్లో .*112/]])('"%s": first of all the call for help, with an order and without one', async (message, first) => {
    const { user, send } = await talk();
    expect((await send(message, null)).text).toMatch(first);
    await delivered(user.id, [dish.id]);
    expect((await send(message, null)).question!.question).toMatch(first);
  });
  it('a food that breaks a rule of the user goes to rule 5, and its first line is not to eat it', async () => {
    const { user, send } = await talk({ allergens: ['peanut'] });
    const id = await delivered(user.id, [dish.id]);
    await send('there were peanuts in it', null);
    expect((await send('yes', null)).text).toMatch(/^Do not eat it\./);
    expect(await cases(user.id, id)).toMatchObject([{ kind: 'against_my_rules', rule: 5 }]);
  });
  it.each(["peanuts, I can't breathe", 'vomiting from milk', "if I eat peanuts I can't breathe"])('"%s" with nothing delivered is an allergy: it goes the way of the food rules', async (message) => {
    const { send } = await talk();
    const asked = await send(message, ['Hm.']);
    expect(asked.text).not.toMatch(/112/);
    expect(asked.question?.question ?? asked.text).not.toBe('');
  });
  it('without a delivered order the message goes its usual way', async () => {
    const { send } = await talk();
    expect((await send('The raita was missing', ['I see no order.'])).text).toBe('I see no order.');
  });
  it('an open bill is not ordered by the yes to a report', async () => {
    const { user, send } = await talk();
    await delivered(user.id, [dish.id]);
    must(await addToCart(user.id, { dish_id: other.id, quantity: 1, replace_cart: false }));
    await send('show me the bill', [[['preview_order']], 'Here.']);
    await send(`The ${dish.name} was missing`, null);
    expect((await send('yes', null)).order).toBeNull();
    expect((await send('yes', ['Hm.'])).order).toBeNull();
  });
});
