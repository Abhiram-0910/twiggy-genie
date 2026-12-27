import { randomUUID } from 'node:crypto';
import type { z } from 'zod';
import { evalTokenInputSchema } from '@/contract';
import { createTestUser, findToken } from '@/server/tokens';
import { loadProfile } from '@/server/users';
import { answerIn } from './answer';
import { MAIN_MODEL, modelById, single } from './models';
import { chatError } from './sentences';
import type { GenieTurn } from './turn';

export type { GenieTurn };
type Conversation = {
  /** Makes a new user, as POST /api/eval/token does. Give this or a token. */
  profile?: z.input<typeof evalTokenInputSchema>;
  token?: string;
  chat_id?: string;
  /** Sent one after another. */
  messages: string[];
  model?: string;
};

async function tokenFor({ profile, token }: Conversation): Promise<string> {
  if (token && !profile) return token;
  if (!profile || token) throw new Error('Give either a profile or a token');
  const made = await createTestUser({ ...evalTokenInputSchema.parse(profile), address: null }, `runGenie-${randomUUID()}`);
  if (!made.ok) throw new Error(made.refusal.message);
  return made.token;
}

/** What the page would show: the bill of the newest answer of a chat, if it brought one. */
const screens = new Map<string, string>();

/** For the evals: the same code as POST /api/chat, in this process, with one model and no spare. */
export async function runGenie(conversation: Conversation): Promise<{ token: string; chat_id: string; turns: GenieTurn[] }> {
  const { chat_id = randomUUID(), messages, model: id = MAIN_MODEL } = conversation;
  const model = modelById(id);
  if (!model) throw new Error(`No key for ${id}`);
  const token = await tokenFor(conversation);
  const userId = (await findToken(token))?.userId;
  const profile = userId && await loadProfile(userId);
  if (!userId || !profile) throw new Error('This token belongs to no user with a profile');
  const turns: GenieTurn[] = [];
  for (const message of messages) {
    // An answer can change it (D327).
    const now = await loadProfile(userId) ?? profile;
    const taken = await answerIn({ userId, profile: now, input: { id: chat_id, message, on_screen: screens.get(chat_id) ?? null }, brain: single(model) });
    if (!taken.ok) throw new Error('error' in taken ? chatError(taken.error).message : taken.refusal.message);
    const turn = await taken.play(() => undefined);
    turns.push(turn);
    if (turn.receipt) screens.set(chat_id, turn.receipt.receipt_id);
    else screens.delete(chat_id);
  }
  return { token, chat_id, turns };
}
