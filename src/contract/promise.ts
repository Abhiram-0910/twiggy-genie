import { z } from 'zod';
import type { Order } from './shop';

/** Wishes to the kitchen, its answers, and what happens when something came wrong (D344, D345). An order without a wish has none of these fields and behaves as before. */

export const MAX_REQUESTS = 3;
export const MAX_REQUEST_LENGTH = 80;
export const REQUEST_KINDS = ['leave_out', 'less', 'more', 'separate', 'other'] as const;
export const REQUEST_ANSWERS = ['waiting', 'can_do', 'cannot'] as const;
export const ANSWERED_BY = ['simulated_kitchen', 'kitchen_screen'] as const;

/** A text as add_to_cart, update_cart_item, POST /api/cart and PATCH /api/cart take it. */
export const requestTextSchema = z.string().trim().min(1).max(MAX_REQUEST_LENGTH);
/** The whole list for one dish: it replaces the one before, and an empty one takes all away. Not sent: nothing changes. */
export const requestListSchema = z.array(requestTextSchema).max(MAX_REQUESTS);

/** On a line of the cart (`items[].kitchen_requests`) and frozen in the same place on the bill. The kitchen has not seen it yet. */
export const askedRequestSchema = z.object({
  id: z.string(),
  kind: z.enum(REQUEST_KINDS),
  text: requestTextSchema.describe('As the user said it'),
});
/** On an order. */
export const kitchenRequestSchema = askedRequestSchema.extend({
  dish_id: z.string(),
  dish: z.string().describe('The line on the bill, with "(Friend 2)" in a group order'),
  answer: z.enum(REQUEST_ANSWERS),
  answered_by: z.enum(ANSWERED_BY).nullable(),
  answered_at: z.iso.datetime().nullable(),
});

/** What an order with requests has on top of `Order`. The five statuses stay the only ones: while somebody is waited for it goes no further than ACCEPTED, and nothing is cooked. */
export const orderPromiseSchema = z.object({
  kitchen_requests: z.array(kitchenRequestSchema),
  /** "kitchen": it has not answered. "you": it said "can't", and the user decides. */
  waiting_for: z.enum(['kitchen', 'you']).nullable(),
  /** "kitchen": then the simulated kitchen answers. "you": then the order is cancelled. */
  waiting_until: z.iso.datetime().nullable(),
  /** Added to `eta_minutes` of the bill, in whole minutes as the page shows them. */
  waited_minutes: z.number().int(),
  /** After a "can't". A cancelled order has the status for it. */
  choice: z.object({ chose: z.literal('cook_as_it_is'), at: z.iso.datetime() }).nullable(),
});

/** POST /api/orders/{id}/choice, owner only: { ok: true, order }. */
export const choiceInputSchema = z.strictObject({ choice: z.enum(['cook_as_it_is', 'cancel']) });

/** POST /api/orders/{id}/kitchen, owner only: a new link, and the one before ends. Only while the order runs. */
export type KitchenLink = { /** /kitchen#<token>. The token is stored as a hash and never shown again. */ url: string };
/**
 * GET /api/kitchen and POST /api/kitchen, both with `Authorization: Kitchen <token>`, answer { ok: true, ticket }. The first GET counts as "somebody opened it".
 * No name, address, mail, price or other order. After delivery or cancelling: NOT_FOUND.
 */
export const kitchenTicketSchema = z.object({
  restaurant_name: z.string(),
  status: z.enum(['PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY']),
  placed_at: z.iso.datetime(),
  as_of: z.iso.datetime(),
  waiting_for: orderPromiseSchema.shape.waiting_for,
  waiting_until: orderPromiseSchema.shape.waiting_until,
  items: z.array(z.object({ dish: z.string(), quantity: z.number().int(), kitchen_requests: z.array(kitchenRequestSchema.omit({ dish_id: true, dish: true })) })),
});
/** Nothing else comes from the kitchen, and no free text. The first answer to a request stays. */
export const kitchenAnswerSchema = z.strictObject({ request_id: z.string().min(1).max(60), answer: z.enum(['can_do', 'cannot']) });

/** What the user reports about a delivered order. The decision is code, src/domain/put-right.ts. */
export const CASE_KINDS = ['missing', 'wrong_dish', 'request_not_followed', 'against_my_rules', 'late', 'other'] as const;
export const CASE_RESULTS = ['refund_simulated', 'shown_only', 'with_a_person'] as const;
/** POST /api/orders/{id}/cases, owner only: { ok: true, case }. GET on the same address: { ok: true, cases }. */
export const caseInputSchema = z.strictObject({
  kind: z.enum(CASE_KINDS),
  /** The line on the bill, as in `kitchenRequestSchema`. Left out for the whole order ("late"). */
  dish: z.string().max(200).optional(),
  quantity: z.number().int().min(1).optional(),
  request_id: z.string().max(60).optional(),
  words: z.string().max(500).optional(),
});
export const caseSchema = z.object({
  case_id: z.string(),
  order_id: z.string(),
  created_at: z.iso.datetime(),
  kind: z.enum(CASE_KINDS),
  dish: z.string().nullable(),
  quantity: z.number().int().nullable(),
  words: z.string().nullable(),
  /** 1 to 7, the row in the table of rules. */
  rule: z.number().int().min(1).max(7),
  /** The facts that the decision rests on, from the bill, the answers of the kitchen and the clock. */
  evidence: z.array(z.object({ says: z.string(), at: z.iso.datetime().nullable() })),
  result: z.enum(CASE_RESULTS),
  /** Rupees. 0 unless `refund_simulated`. */
  amount: z.number().int(),
  /** The decision in one or two sentences, said word for word on the page and in the chat. */
  says: z.string(),
  /** POST /api/cases/{case_id}/disagree, without a reason: the result becomes `with_a_person`. */
  disagreed_at: z.iso.datetime().nullable(),
});

/** From delivered orders of this demo that the user answered. Null below KITCHEN_RECORD_FROM. Never part of the sorting. */
export const KITCHEN_RECORD_FROM = 3;
export const kitchenRecordSchema = z.object({
  restaurant_id: z.string(),
  answered_deliveries: z.number().int(),
  dishes: z.number().int(),
  dishes_right: z.number().int(),
  requests: z.number().int(),
  requests_kept: z.number().int(),
});

export type RequestKind = (typeof REQUEST_KINDS)[number];
export type AskedRequest = z.infer<typeof askedRequestSchema>;
export type KitchenRequest = z.infer<typeof kitchenRequestSchema>;
export type OrderPromise = z.infer<typeof orderPromiseSchema>;
export type PromisedOrder = Order & Partial<OrderPromise>;
export type Choice = z.infer<typeof choiceInputSchema>['choice'];
export type KitchenTicket = z.infer<typeof kitchenTicketSchema>;
export type KitchenAnswer = z.infer<typeof kitchenAnswerSchema>;
export type CaseKind = (typeof CASE_KINDS)[number];
export type CaseInput = z.infer<typeof caseInputSchema>;
export type Case = z.infer<typeof caseSchema>;
export type KitchenRecord = z.infer<typeof kitchenRecordSchema>;
