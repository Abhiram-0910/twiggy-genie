import { createUIMessageStream, createUIMessageStreamResponse } from 'ai';
import { answerIn } from '@/agent/answer';
import { defaultBrain } from '@/agent/models';
import { languageOf } from '@/agent/language';
import { chatError } from '@/agent/sentences';
import type { Emit } from '@/agent/toolbox';
import { chatInputSchema, type GenieMessage } from '@/contract';
import { logFault } from '@/server/fault';
import { checked, readJson, userRoute } from '@/server/http';
import { loadProfile, PROFILE_MISSING } from '@/server/users';

export const maxDuration = 60;

/** One message in, the answer as a stream of parts out. See docs/agent-contract.md. */
export const POST = userRoute(async (userId, request) => checked(chatInputSchema, await readJson(request), async (input) => {
  const profile = await loadProfile(userId);
  if (!profile) return PROFILE_MISSING;
  const taken = await answerIn({ userId, profile, input, brain: defaultBrain() });
  if ('refusal' in taken) return taken;
  const stream = createUIMessageStream<GenieMessage>({
    async execute({ writer }) {
      const emit: Emit = (part) => writer.write(part);
      emit({ type: 'start', messageId: crypto.randomUUID() });
      if (!taken.ok) emit({ type: 'data-error', data: chatError(taken.error, languageOf(input.message)) });
      else {
        try {
          const { usage } = await taken.play(emit);
          emit({ type: 'finish', messageMetadata: usage });
          return;
        } catch (error) {
          const request = logFault('POST /api/chat', error);
          emit({ type: 'data-error', data: chatError('TEMPORARY_ERROR', languageOf(input.message), request) });
        }
      }
      emit({ type: 'finish' });
    },
  });
  return createUIMessageStreamResponse({ stream });
}));
