import type { Profile, refuse } from '@/contract';
import type { MessageInput } from '@/voice/input';
import { keepsBill } from './keeps-bill';
import type { Brain } from './models';
import { closeChat, type NotOpened, openChat } from './store';
import type { Emit } from './toolbox';
import { type GenieTurn, NO_USAGE, playTurn } from './turn';

type Question = { userId: string; profile: Profile; input: MessageInput; brain: Brain | null; /** The number that the page gave to this request. */ request_id?: string };
type Taken = { ok: true; play: (emit: Emit) => Promise<GenieTurn> } | NotOpened | ReturnType<typeof refuse>;

/** Takes the chat, and returns the function that answers in it. Whatever happens, the chat is stored and free again. */
export async function answerIn({ userId, profile, input, brain, request_id }: Question): Promise<Taken> {
  const opened = await openChat(userId, input.id, request_id);
  if (!opened.ok) return opened;
  return {
    ok: true,
    async play(emit) {
      try {
        const { turn, chat } = await playTurn({ userId, profile, chat: opened.chat, input, brain, emit });
        await closeChat(chat, turn.usage);
        return turn;
      } catch (error) {
        const { chat } = opened;
        await closeChat(keepsBill(input.message, chat.state.receipt?.receipt) ? chat : { ...chat, state: { ...chat.state, receipt: null } }, NO_USAGE);
        throw error;
      }
    },
  };
}
