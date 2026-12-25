import { randomUUID } from 'node:crypto';
import type { ModelMessage } from 'ai';
import { and, count, eq, gt } from 'drizzle-orm';
import { type ChatErrorCode, type ChatUsage, refuse } from '@/contract';
import { CHAT_MESSAGES_PER_DAY } from '@/contract/policy';
import { db } from '@/db/client';
import { chat, chatUsage, user } from '@/db/schema';
import { type ChatState, NEW_CHAT } from './state';

export { CHAT_MESSAGES_PER_DAY as MESSAGES_PER_DAY };
/** Longer than one answer may take. A crashed answer blocks its chat until then and no longer. */
const BUSY_MS = 70_000;

export type OpenChat = { id: string; usage_id: string; messages: ModelMessage[]; state: ChatState };
/** `copy`: the browser sent the same message again by itself. The first one is answered or still runs. */
export type NotOpened = { ok: false; error: ChatErrorCode; copy?: true };
type Opened = { ok: true; chat: OpenChat } | NotOpened | ReturnType<typeof refuse>;

/** Takes the chat for one answer: checks the owner, the daily limit and that no other answer runs. */
export async function openChat(userId: string, id: string, usage_id: string = randomUUID()): Promise<Opened> {
  return db.transaction(async (tx) => {
    // The lock on the user makes two messages at the same moment count one after the other.
    await tx.select({ id: user.id }).from(user).where(eq(user.id, userId)).for('update');
    await tx.insert(chat).values({ id, user_id: userId, messages: [], state: NEW_CHAT }).onConflictDoNothing();
    const [row] = await tx.select().from(chat).where(and(eq(chat.id, id), eq(chat.user_id, userId))).for('update');
    if (!row) return refuse('NOT_FOUND', 'You have no such chat. Start a new one.');
    const [copy] = await tx.select({ id: chatUsage.id }).from(chatUsage).where(eq(chatUsage.id, usage_id));
    if (copy) return { ok: false as const, error: 'CHAT_BUSY' as const, copy: true as const };
    const now = Date.now();
    if (row.busy_until && row.busy_until.getTime() > now) return { ok: false as const, error: 'CHAT_BUSY' as const };
    const [today] = await tx.select({ messages: count() }).from(chatUsage)
      .where(and(eq(chatUsage.user_id, userId), gt(chatUsage.created_at, new Date(now - 24 * 60 * 60_000))));
    if (today && today.messages >= CHAT_MESSAGES_PER_DAY) return { ok: false as const, error: 'DAILY_LIMIT' as const };
    await tx.insert(chatUsage).values({ id: usage_id, user_id: userId, chat_id: id });
    await tx.update(chat).set({ busy_until: new Date(now + BUSY_MS) }).where(eq(chat.id, id));
    return { ok: true as const, chat: { id, usage_id, messages: row.messages, state: row.state } };
  });
}

/** Stores what happened and frees the chat, in one step. */
export async function closeChat({ id, usage_id, messages, state }: OpenChat, usage: ChatUsage): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.update(chat).set({ messages, state, busy_until: null, updated_at: new Date() }).where(eq(chat.id, id));
    await tx.update(chatUsage).set(usage).where(eq(chatUsage.id, usage_id));
  });
}
