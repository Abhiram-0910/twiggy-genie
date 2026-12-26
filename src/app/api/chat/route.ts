import { createUIMessageStream, createUIMessageStreamResponse } from 'ai';
import { z } from 'zod';
import { answerIn } from '@/agent/answer';
import { defaultBrain } from '@/agent/models';
import { languageSpoken } from '@/agent/language';
import { chatError } from '@/agent/sentences';
import type { Emit } from '@/agent/toolbox';
import type { GenieTurn } from '@/agent/turn';
import type { ChatError, GenieMessage } from '@/contract';
import { logFault } from '@/server/fault';
import { checked, readJson, userRoute } from '@/server/http';
import { CHOSEN } from '@/agent/language-wish';
import { languageOfUser, loadProfile, PROFILE_MISSING } from '@/server/users';
import { noFreeGoogle } from '@/voice/country';
import { messageSchema } from '@/voice/input';

export const maxDuration = 60;

/** One message in, the answer as a stream of parts out. The parts: docs/api.md, src/contract/chat.ts. */
export const POST = userRoute(async (userId, request) => checked(messageSchema, await readJson(request), async (input) => {
  const profile = await loadProfile(userId);
  if (!profile) return PROFILE_MISSING;
  const taken = await answerIn({ userId, profile, input, brain: defaultBrain(!noFreeGoogle(request)), request_id: z.uuid().safeParse(request.headers.get('x-request-id')).data });
  if ('refusal' in taken) return taken;
  // To the page this is a lost connection, which it is: it looks at the cart and the orders for what the first request did.
  if (!taken.ok && taken.copy) return new Response(null, { status: 409 });
  const language = async () => CHOSEN[await languageOfUser(userId).catch(() => 'auto' as const)] ?? languageSpoken(input.message, input);
  const stream = createUIMessageStream<GenieMessage>({
    async execute({ writer }) {
      const emit: Emit = (part) => writer.write(part);
      /** For the live voice: what it reads aloud. It is no part of the history. */
      const tell = (say: GenieTurn['say']) => { if (say && input.live) writer.write({ type: 'data-say', data: say, transient: true } as unknown as Parameters<Emit>[0]); };
      const fail = (error: ChatError) => {
        emit({ type: 'data-error', data: error });
        tell({ text: error.message });
      };
      emit({ type: 'start', messageId: crypto.randomUUID() });
      if (!taken.ok) fail(chatError(taken.error, await language()));
      else {
        try {
          const { usage, say } = await taken.play(emit);
          tell(say);
          emit({ type: 'finish', messageMetadata: usage });
          return;
        } catch (error) {
          const request = logFault('POST /api/chat', error);
          fail(chatError('TEMPORARY_ERROR', await language(), request));
        }
      }
      emit({ type: 'finish' });
    },
  });
  return createUIMessageStreamResponse({ stream });
}));
