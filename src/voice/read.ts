import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { refuse, type Result } from '@/contract';
import { db } from '@/db/client';
import { chat } from '@/db/schema';
import { readRight } from './yes';

export const readSchema = z.strictObject({
  id: z.uuid().describe('The conversation'),
  receipt_id: z.string().max(100),
  said: z.string().max(4000).describe('The transcript of what the voice said. The page sends it only when it played to its end without an interruption'),
});

/** The page reports that the bill was read aloud. The clock of the server starts here, once for each reading. */
export async function markRead(userId: string, { id, receipt_id, said }: z.infer<typeof readSchema>): Promise<Result<{ read: boolean }>> {
  return db.transaction(async (tx) => {
    const [row] = await tx.select().from(chat).where(and(eq(chat.id, id), eq(chat.user_id, userId))).for('update');
    if (!row) return refuse('NOT_FOUND', 'You have no such chat.');
    const { aloud, receipt } = row.state;
    const busy = row.busy_until !== null && row.busy_until.getTime() > Date.now();
    if (busy || !aloud?.text || aloud.receipt_id !== receipt_id || receipt?.receipt_id !== receipt_id || aloud.read_at !== null) return { ok: true as const, read: false };
    const read = readRight(said, aloud, receipt.receipt.total, receipt.receipt.items);
    await tx.update(chat).set({ state: { ...row.state, aloud: { ...aloud, misread: !read, ...(read && { read_at: Date.now() }) } } }).where(eq(chat.id, id));
    return { ok: true as const, read };
  });
}
