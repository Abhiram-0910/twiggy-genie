import { expect, it, vi } from 'vitest';
import * as models from '@/agent/models';
import { localBackend } from '../../evals/http';
import { summarizeTrace } from '../../evals/trace-metrics';
import { fakeModel } from '../agent/fake';

it('records provider calls separately from MCP calls and code-only approval', async () => {
  const provider = vi.spyOn(models, 'modelById').mockReturnValue(fakeModel([
    [['add_to_cart', { dish_id: 'D0618' }]], [['preview_order']], 'Kadai Paneer is on the bill.',
  ]));
  try {
    const backend = await localBackend();
    const token = await backend.start({ city: 'Bengaluru', diet: 'veg', allergens: [], budget: 500 });
    const message = 'One Kadai Paneer, please.';
    const first = await backend.run({ token, messages: [message] });
    const yes = await backend.run({ token, chat_id: first.chat_id, messages: ['yes'] });
    expect(first.model_calls).toBe(3);
    expect(yes.model_calls).toBe(0);
    expect(yes.turns[0]?.outcome).toBe('ordered');
    const turns = [{ message, reply: first.turns[0]!, model_calls: first.model_calls }, { message: 'yes', reply: yes.turns[0]!, model_calls: yes.model_calls }];
    expect(summarizeTrace([{ tool_calls: 3, turns }])).toMatchObject({ total_tool_calls: 3, model_calls: 3, refused_tool_calls: 0 });
    expect(summarizeTrace([{ tool_calls: 3, turns: turns.map(({ message, reply }) => ({ message, reply })) }]).model_calls).toBeNull();
    expect(summarizeTrace([{ tool_calls: null, turns }])).toMatchObject({ total_tool_calls: null, observed_tool_calls: 3 });
  } finally {
    provider.mockRestore();
  }
});
