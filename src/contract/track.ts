import { z } from 'zod';
import { deliverySchema, progressSchema } from './shop';

const placeSchema = z.object({ lat: z.number(), lng: z.number() });
/** Whole minutes, rounded up. Null when the order is cancelled. */
const leftSchema = z.number().int().nullable();

/**
 * The way of the food, for the owner of the order on our own pages. No tool returns it, and no friend of a group gets it.
 * GET /api/orders/{id}/track answers { ok: true, track }.
 */
export const trackSchema = progressSchema.extend({
  order_id: z.string(),
  placed_at: z.iso.datetime(),
  cancelled_at: z.iso.datetime().nullable(),
  /** The clock of the server when it answered. The page counts on from here, because its own clock may be wrong. */
  as_of: z.iso.datetime(),
  kitchen_name: z.string(),
  /** Of the kitchen, so of this order. The city of the profile may be another one by now. */
  city: z.string(),
  /** Null: no map. The order is cancelled, or it is older than this field. */
  places: z.object({ kitchen: placeSchema, destination: placeSchema }).nullable(),
  ...deliverySchema.shape,
  /** Share of the cooking that is done, 0 to 1. */
  cooked: z.number().min(0).max(1),
  /** Share of the direct line that is done, 0 to 1. Only while OUT_FOR_DELIVERY, otherwise null. */
  on_the_way: z.number().min(0).max(1).nullable(),
  prep_minutes_left: leftSchema,
  travel_minutes_left: leftSchema,
  /** Always the sum of the two above; at the start it is eta_minutes. */
  minutes_left: leftSchema,
  km_left: z.number().nullable(),
  /** So many seconds stand for eta_minutes: the simulator runs faster than real life. */
  shown_seconds: z.number().int(),
  /** Only for an order with wishes to the kitchen: how far it stands behind the clock, and if it is still held. */
  wait: z.object({ seconds: z.number().int(), holds: z.boolean() }).optional(),
});

export type Track = z.infer<typeof trackSchema>;
/** What is fixed when the order is placed or cancelled. All the rest follows from the clock. */
export type TrackedOrder = Pick<Track, 'order_id' | 'placed_at' | 'cancelled_at' | 'kitchen_name' | 'city' | 'places' | 'wait' | keyof z.infer<typeof deliverySchema>>;
