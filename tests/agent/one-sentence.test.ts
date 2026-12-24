import { describe, expect, it, vi } from 'vitest';
import { single } from '@/agent/models';
import type { Language } from '@/agent/language';
import { sentencesIn } from '@/agent/sentences';
import type { ToolName } from '@/contract';
import { pick } from '../server/helpers';
import { fakeModel, type Script, talk } from './fake';

const dish = pick(({ veg_type }, open, city) => veg_type === 'veg' && open && city === 'Bengaluru');
const toBill: Script[number] = [['add_to_cart', { dish_id: dish.id }], ['preview_order']];
const ending = (language: Language) => `${sentencesIn(language).here} ${sentencesIn(language).closing({ total: dish.price, items: [{ name: dish.name, quantity: 1 }] })}`;
const shown = (parts: { type: string; delta?: string }[]) => parts.map(({ delta }) => delta ?? '').join('');

describe('an answer always says something', () => {
  it.each([['a masala dosa', 'English'], ['mujhe dosa chahiye', 'Hinglish'], ['मुझे डोसा चाहिए', 'Hindi'], ['నాకు దోశ కావాలి', 'Telugu']] as const)(
    'when the model stops after the bill without a word: %s', async (message, language) => {
      const { parts, send } = await talk();
      const { text, outcome } = await send(message, [toBill, '']);
      expect(outcome).toBe('receipt');
      expect(text).toBe(ending(language));
      expect(shown(parts)).toBe(text);
    });

  it('also when its only words came before the bill', async () => {
    const { send } = await talk();
    const model = fakeModel(['']);
    const real = model.doStream.bind(model);
    let step = 0;
    vi.spyOn(model, 'doStream').mockImplementation(async (options) => (step++ ? real(options) : {
      stream: new ReadableStream({ start(controller) {
        controller.enqueue({ type: 'text-start', id: '0' });
        controller.enqueue({ type: 'text-delta', id: '0', delta: 'Let me look.' });
        controller.enqueue({ type: 'text-end', id: '0' });
        for (const [toolName, args] of [['add_to_cart', { dish_id: dish.id }], ['preview_order', {}]] as [ToolName, object][]) controller.enqueue({ type: 'tool-call', toolCallId: toolName, toolName, input: JSON.stringify(args) });
        controller.enqueue({ type: 'finish', finishReason: { unified: 'tool-calls', raw: undefined }, usage: { inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 }, outputTokens: { total: 1, text: 1, reasoning: 0 } } });
        controller.close();
      } }),
    }));
    expect((await send('a masala dosa', single(model))).text).toBe(`Let me look.\n${ending('English')}`);
  });

  it('keeps the words of the model when it has some, and asks for the order itself', async () => {
    const { parts, send } = await talk();
    const { text } = await send('a masala dosa', [toBill, 'A crisp dosa. Shall I?']);
    expect(text).toBe(`A crisp dosa.\n${sentencesIn('English').closing({ total: dish.price, items: [{ name: dish.name, quantity: 1 }] })}`);
    expect(shown(parts)).not.toContain('Shall I?');
  });
});

describe('the one question about a wish that names nothing', () => {
  it.each([
    ['something nice', 'English'], ['surprise me', 'English'], ['I am hungry', 'English'], ['kuch accha khilao', 'Hinglish'], ['kuch bhi chalega', 'Hinglish'],
    ['कुछ अच्छा खिलाओ', 'Hindi'], ['कुछ भी', 'Hindi'], ['ఏదైనా మంచిది', 'Telugu'], ['emaina manchidi', 'Telugu'],
  ] as const)('%s', async (message, language) => {
    const { send } = await talk();
    const { question, outcome, usage } = await send(message, []);
    expect(outcome).toBe('question');
    expect(question?.question).toBe(sentencesIn(language).food_question);
    expect(question!.question.match(/[?？]/g)).toHaveLength(1);
    expect(usage.model).toBeNull();
  });

  it.each(['anything', 'you decide', 'kuch bhi', 'कुछ भी', 'ఏదైనా'])('is not asked a second time after "%s": the model gets dishes to choose from and no way to ask', async (reply) => {
    const { send } = await talk();
    await send('something nice');
    const model = fakeModel([toBill, '']);
    const { outcome, question } = await send(reply, single(model));
    expect([outcome, question]).toEqual(['receipt', null]);
    const [first] = model.doStreamCalls;
    expect(first!.tools?.map(({ name }) => name)).not.toContain('ask_user');
    expect(JSON.stringify(first!.prompt.at(-1))).toMatch(/user_leaves_the_choice_to_you.*suits.*dish_id/);
  });

  it.each(['something nice and spicy', 'kuch teekha', 'कुछ मीठा', 'something good under 200', 'any dessert'])('is not asked when the message names something: %s', async (message) => {
    const { send } = await talk();
    expect((await send(message, ['Fine.'])).text).toBe('Fine.');
  });
});
