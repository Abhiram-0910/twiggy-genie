import { z } from 'zod';

export const REFUSAL_CODES = [
  'INVALID_INPUT',
  'UNAUTHENTICATED',
  'PROFILE_MISSING',
  'RATE_LIMITED',
  'NOT_FOUND',
  'DIET_CONFLICT',
  'ALLERGEN_CONFLICT',
  'RESTAURANT_CLOSED',
  'OUT_OF_AREA',
  'OTHER_RESTAURANT_IN_CART',
  'CART_EMPTY',
  'OVER_LIMIT',
  'TOO_SLOW',
  'SECOND_CONFIRMATION_NEEDED',
  'CONFIRMATION_INVALID',
  'CONFIRMATION_EXPIRED',
  'CONFIRMATION_USED',
  'CART_CHANGED',
  'CANNOT_CANCEL',
  'TEMPORARY_ERROR',
] as const;

export const refusalSchema = z.object({
  code: z.enum(REFUSAL_CODES),
  message: z.string().describe('One or two plain sentences that can be shown to the user'),
  dish_ids: z.array(z.string()).optional().describe('The dishes that caused the refusal'),
  order_id: z.string().optional().describe('CONFIRMATION_USED: the order this id already placed'),
  confirmation_id: z.string().optional().describe('SECOND_CONFIRMATION_NEEDED: the only id that will order now'),
  expires_at: z.string().optional().describe('When that second confirmation id stops working'),
});

export type RefusalCode = (typeof REFUSAL_CODES)[number];
export type Refusal = z.infer<typeof refusalSchema>;
/** What every service returns: the facts, or one refusal. Services never throw for a rule. */
export type Result<T> = ({ ok: true } & T) | { ok: false; refusal: Refusal };

export function refuse(code: RefusalCode, message: string, more: Omit<Refusal, 'code' | 'message'> = {}) {
  return { ok: false as const, refusal: { code, message, ...more } };
}
