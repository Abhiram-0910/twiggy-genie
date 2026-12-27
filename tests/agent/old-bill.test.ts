import { describe, expect, it } from 'vitest';
import { keepsBill } from '@/agent/keeps-bill';
import { listOrders } from '@/server/orders';
import { must } from '../server/helpers';
import { type Script, talk } from './fake';

const dish = 'D0618'; // Kadai Paneer, ₹272, Bengaluru
const shown: Script = [[['add_to_cart', { dish_id: dish }]], [['preview_order']], 'Kadai Paneer for ₹272. Say yes when I should place it.'];
/** A model that takes a yes for a yes to the old bill, whatever was said in between. */
const orders: Script = [[['place_order']], 'Placed.'];

/** Bill, then a message that the model answers with neither a question nor a new bill, then "yes". */
async function afterwards(message: string, answer: Script = ['All right.']) {
  const { user, send } = await talk({ budget: 5000 });
  await send('kadai paneer please', shown);
  await send(message, answer);
  const turn = await send('yes', orders);
  const count = async () => must(await listOrders(user.id)).orders.length;
  return { turn, send, count };
}

describe('a yes after a wish for a change that Genie did not carry out', () => {
  it.each([
    'make it two', 'something less spicy instead', 'swap it for a dosa', 'can you make it less spicy?', 'could I get it without rice?', 'what about a dosa instead?',
    'do you have masala dosa?', 'is there something cheaper?', 'actually I would like a biryani', 'no', 'wait, add a lassi',
    'isko badal do', 'kya ise kam teekha kar sakte ho?', 'iski jagah dosa', 'इसे बदल दो', 'क्या इसे कम तीखा कर सकते हो?', 'దీన్ని మార్చండి', 'idi vaddu, vere cheppu',
  ])('does not order the old bill: %s', async (message) => {
    expect(await (await afterwards(message)).count()).toBe(0);
  });

  it('does not order it either when the model failed on the change', async () => {
    expect(await (await afterwards('make it two', [new Error('gone')])).count()).toBe(0);
  });
});

describe('a plain question about the dish', () => {
  it.each([
    'is it very spicy?', 'is it very spicy', 'does it have butter?', 'how long will it take?', 'what is in it?', 'when will it arrive?', 'how much is the total?',
    'kya yeh teekha hai?', 'yeh kitne ka hai', 'क्या यह तीखा है?', 'ఇది కారంగా ఉంటుందా?', 'looks good', 'thanks',
  ])('leaves the bill open, and the yes to it counts when it is on the screen again: %s', async (message) => {
    const { turn, send, count } = await afterwards(message);
    expect(turn).toMatchObject({ outcome: 'receipt', receipt: { receipt: { total: 272 } }, tool_calls: [] });
    expect(await count()).toBe(0);
    expect(await send('yes', null)).toMatchObject({ outcome: 'ordered' });
    expect(await count()).toBe(1);
  });
});

it('reads the longest message at once, whatever stands in it', () => {
  for (const part of ['can it ', 'kya ye ', 'is it ', 'కారం ఇది ', 'thanks ', 'haan ji ', '  ', 'kar', 'a']) {
    for (const end of ['', '?', 'x', ' instead']) {
      const started = performance.now();
      keepsBill(part.repeat(500).slice(0, 500 - end.length) + end, null);
      expect(performance.now() - started, part + end).toBeLessThan(100);
    }
  }
});
