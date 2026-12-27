import { describe, expect, it } from 'vitest';
import { withSpare } from '@/agent/models';
import { fakeModel, type Part, type Script, talk } from './fake';

const dish = 'D0618'; // Kadai Paneer, ₹272, Bengaluru
const half = 'I looked for a curry and the best one is Kad';
const gone = new Error('gone');
const bill: Script = [[['add_to_cart', { dish_id: dish }]], [['preview_order']]];
/** What stands on the page as the text of the answer. */
const onPage = (parts: Part[]) => parts.flatMap((part) => (part.type === 'text-delta' ? [part.delta] : [])).join('\n');
const twoModels = (main: Script, spare: Script) => withSpare(fakeModel(main), fakeModel(spare, 'gemini-3.5-flash-lite'));

const ways: [string, (before?: Script) => Script | ReturnType<typeof twoModels>][] = [
  ['an error in the stream', (before = []) => [...before, { half, then: gone }]],
  ['the output limit', (before = []) => [...before, { half, then: 'length' }]],
  ['a reason of the provider', (before = []) => [...before, { half, then: 'other' }]],
  ['a stream without an end', (before = []) => [...before, { half, then: 'nothing' }]],
  ['main and spare model, one after the other', (before = []) => twoModels([...before, { half, then: gone }], [{ half: 'The best one is', then: gone }])],
  ['the spare model alone', (before = []) => twoModels([gone], [...before, { half, then: 'other' }])],
];

describe.each(ways)('an answer that breaks off by %s', (_name, broken) => {
  it('says that it was cut off and that nothing was ordered, with a way to try again', async () => {
    const { send, parts } = await talk({ budget: 5000 });
    const turn = await send('a curry please', broken());
    expect(onPage(parts)).toMatch(/My answer was cut off here, and nothing was ordered with it\.$/);
    expect(turn).toMatchObject({ outcome: 'error', order: null, error: { can_retry: true } });
  });

  it('beside a bill names the bill and that nothing was ordered', async () => {
    const { send, parts } = await talk({ budget: 5000 });
    const turn = await send('a curry please', broken(bill));
    expect(turn).toMatchObject({ outcome: 'receipt', error: null });
    expect(onPage(parts)).toMatch(/cut off here, and nothing was ordered with it\. Here is your receipt\. Shall I place the order for 1 Kadai Paneer \(Regular\), ₹272\?$/);
    expect(await send('yes')).toMatchObject({ outcome: 'ordered' });
  });

  it('has no part in an order: code shows the bill again and places it', async () => {
    const { send, parts } = await talk({ budget: 5000 });
    await send('kadai paneer', [...bill, 'Say yes when I should place it.']);
    await send('is it spicy?', ['Yes, 4 of 5. Say yes when I should place it.']);
    expect(await send('yes', broken([[['place_order']]]))).toMatchObject({ outcome: 'receipt', error: null });
    expect(await send('yes', broken([[['place_order']]]))).toMatchObject({ outcome: 'ordered', error: null });
    expect(onPage(parts)).toMatch(/^Your order is placed\./);
  });
});

it('speaks the language of the user', async () => {
  const { send, parts } = await talk({ budget: 5000 });
  await send('mujhe kuch teekha chahiye', [{ half: 'Maine dekha aur', then: gone }]);
  expect(onPage(parts)).toContain('kat gaya');
});

it('a whole answer gets no such words, also when only the spare model finished it', async () => {
  const { send, parts } = await talk({ budget: 5000 });
  await send('a curry please', ['I can offer Kadai Paneer.']);
  expect(onPage(parts)).toBe('I can offer Kadai Paneer.');
  await send('a curry please', twoModels([{ half, then: gone }], ['I can offer Kadai Paneer.']));
  expect(onPage(parts)).toBe(`${half}\nI can offer Kadai Paneer.`);
});
