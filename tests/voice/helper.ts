import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { answerIn } from '@/agent/answer';
import { single } from '@/agent/models';
import type { ProfileInput } from '@/contract';
import { db } from '@/db/client';
import { chat } from '@/db/schema';
import { listOrders } from '@/server/orders';
import { loadProfile } from '@/server/users';
import type { MessageInput } from '@/voice/input';
import { markRead } from '@/voice/read';
import { fakeModel, type Part, type Script } from '../agent/fake';
import { must, newUser } from '../server/helpers';

export const DISH = 'D0618'; // Kadai Paneer, 272 rupees
export const bill = (dish_id = DISH, quantity = 1): Script => [[['add_to_cart', { dish_id, quantity }]], [['preview_order']], 'I took the best rated one.'];

/** A spoken conversation of one fresh user. The model is scripted; agent, rules and database are real. */
export async function speak(over: Partial<ProfileInput> = {}) {
  const user = await newUser(over);
  const id = randomUUID();
  const parts: Part[] = [];
  /** What the page shows: the bill of the newest answer. */
  let on_screen: string | null = null;
  /** `heard` null: typed. */
  async function say(message: string, { heard = message, script = [], ...more }: { heard?: string | null; script?: Script } & Omit<Partial<MessageInput>, 'heard'> = {}) {
    const taken = await answerIn({ userId: user.id, profile: (await loadProfile(user.id))!, input: { id, message, on_screen, ...(heard !== null && { heard, spoken: true, live: true as const }), ...more }, brain: single(fakeModel(script)) });
    if (!taken.ok) throw new Error(JSON.stringify(taken));
    parts.length = 0;
    const turn = await taken.play((part) => parts.push(part));
    on_screen = turn.receipt?.receipt_id ?? null;
    return turn;
  }
  const stateOf = async () => (await db.select().from(chat).where(eq(chat.id, id)))[0]!.state;
  return {
    user, id, parts, say, stateOf,
    /** The page reports what the voice said. By default it read the sentence of the server. */
    read: async (said?: string, receipt_id?: string) => {
      const { aloud } = await stateOf();
      return must(await markRead(user.id, { id, receipt_id: receipt_id ?? aloud?.receipt_id ?? 'none', said: said ?? aloud?.text ?? '' })).read;
    },
    change: async (more: object) => { await db.update(chat).set({ state: { ...await stateOf(), ...more } }).where(eq(chat.id, id)); },
    orders: async () => must(await listOrders(user.id)).orders.length,
  };
}
