import type { UIMessage } from 'ai';
import { z } from 'zod';
import type { AskedFor, Profile } from './catalog';
import type { RefusalCode } from './refusal';
import type { SearchResult } from './search';
import type { Cart, Order, Receipt, OrderStatus } from './shop';
import type { ToolName } from './tools';

export const MAX_MESSAGE_CHARS = 500;

/** Body of POST /api/chat. The browser never sends older messages: a history from outside could fake a receipt. */
export const chatInputSchema = z.strictObject({
  id: z.uuid().describe('Made by the browser once per conversation'),
  message: z.string().trim().min(1).max(MAX_MESSAGE_CHARS),
  receipt_id: z.string().max(100).optional().describe('Only from the yes button: the receipt the user saw next to it'),
  on_screen: z.string().max(100).nullable().optional().describe('The receipt whose bill stood on the screen when the user typed, tapped or spoke. A yes orders only this one. A repeated request keeps its first value'),
  spoken: z.boolean().optional().describe('True when the message came from the microphone. A spoken yes never orders.'),
});

export const CHAT_ERROR_CODES = [
  'DAILY_LIMIT', 'CHAT_BUSY', 'RECEIPT_OUTDATED', 'MODEL_UNAVAILABLE', 'TIME_LIMIT', 'STEP_LIMIT', 'TEMPORARY_ERROR',
] as const;
export type ChatErrorCode = (typeof CHAT_ERROR_CODES)[number];

/** One tool call. Sent twice with the same part id: first "running", then the result. */
export type ChatStep = {
  tool: ToolName;
  says: string;
  state: 'running' | 'done' | 'refused';
  args: Record<string, unknown>;
  /** Names of the arguments that code added or tightened from the user's own words. */
  added: string[];
  refusal_code?: RefusalCode;
  /** The words of the refusal. */
  problem?: string;
  /** When it began, and how long it took. */
  at?: string;
  ms?: number;
  /** The few numbers of the result that a person wants to see. */
  result?: { dishes?: number; in_cart?: number; total?: number; status?: OrderStatus };
};
export type ChatQuestion = {
  /** second_yes: nothing is ordered yet, the total is above 2,000 rupees or the budget. */
  kind: 'clarify' | 'second_yes';
  question: string;
  options: string[];
};
/** The confirmation id stays on the server. `receipt_id` only says which receipt a yes belongs to and orders nothing. */
export type ChatReceipt = { receipt_id: string; expires_at: string; receipt: Receipt };
export type ChatError = { code: ChatErrorCode; message: string; can_retry: boolean };

/** What holds for this order right now: the profile with everything the user asked for on top. Show this, not the profile. */
export type Rules = Omit<Profile, 'address'> & { asked_for: AskedFor | null };
/** The same with the limits named in this chat. `whole_order`: max_total holds however many dishes there are. */
export type ChatRules = Rules & { limits: { max_price?: number; max_total?: number; whole_order?: boolean; max_eta_minutes?: number } };

/** Sent with the finish part. `rupees` is null when a model has no known price. */
export type ChatUsage = {
  model: string | null;
  input_tokens: number;
  cached_tokens: number;
  output_tokens: number;
  rupees: number | null;
  ms: number;
};

/** The message type for useChat. Every key is a part of type "data-<key>". */
export type GenieMessage = UIMessage<ChatUsage, {
  rules: ChatRules;
  step: ChatStep;
  search: SearchResult;
  cart: Cart;
  question: ChatQuestion;
  receipt: ChatReceipt;
  order: Order;
  error: ChatError;
}>;

export type ChatInput = z.infer<typeof chatInputSchema>;
