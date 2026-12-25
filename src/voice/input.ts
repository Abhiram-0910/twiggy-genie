import { z } from 'zod';
import { chatInputSchema } from '@/contract';

export const MAX_HEARD_CHARS = 2000;

/**
 * Body of POST /api/chat. For a spoken message `message` is the cleaned sentence of a model, and `heard` what was really said. The wish
 * is read from the first; food rules, limits and a yes are never taken from the first alone.
 */
export const messageSchema = chatInputSchema.extend({
  heard: z.string().trim().max(MAX_HEARD_CHARS).optional().describe('The transcript of a spoken message, word for word. Empty when none came'),
  live: z.literal(true).optional().describe('The live voice reads the answer aloud. Only then can a spoken yes order'),
  language: z.enum(['English', 'Hinglish', 'Hindi', 'Telugu']).optional().describe('Only from the live voice: what was spoken. The words themselves count first'),
})
  .refine(({ heard, receipt_id }) => heard === undefined || receipt_id === undefined, 'A spoken message is no tap on a receipt')
  .refine(({ heard, live }) => !live || heard !== undefined, 'The live voice sends what it heard');
export type MessageInput = z.infer<typeof messageSchema>;
