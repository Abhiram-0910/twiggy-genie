import { z } from 'zod';
import { chatInputSchema } from '@/contract';

export const MAX_HEARD_CHARS = 2000;

/**
 * Body of POST /api/chat. For a message of the live voice, `message` is the cleaned sentence of the voice model, and `heard` what was
 * really said. The wish is read from the first; food rules, limits and a yes are never taken from the first alone.
 */
export const messageSchema = chatInputSchema.extend({
  heard: z.string().trim().max(MAX_HEARD_CHARS).optional().describe('Only from the live voice: the transcript, word for word. Empty when none came'),
  language: z.enum(['English', 'Hinglish', 'Hindi', 'Telugu']).optional().describe('Only from the live voice: what was spoken. The words themselves count first'),
  message_id: z.uuid().optional().describe('New for each message. A browser sends a request again by itself when the connection breaks, with the same number'),
}).refine(({ heard, receipt_id }) => heard === undefined || receipt_id === undefined, 'A spoken message is no tap on a receipt');
export type MessageInput = z.infer<typeof messageSchema>;
