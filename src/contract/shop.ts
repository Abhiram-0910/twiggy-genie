import { z } from 'zod';
import { allergenSchema, askedForSchema, dishSchema, restaurantSchema } from './catalog';
import { askedRequestSchema, orderPromiseSchema } from './promise';

/** A restaurant as tools show it: no description, because that text is untrusted. */
export const restaurantCardSchema = restaurantSchema
  .omit({ id: true, description: true, lat: true, lng: true })
  .extend({ restaurant_id: z.string() });

export const dishCardSchema = dishSchema.omit({ id: true, restaurant_id: true }).extend({ dish_id: z.string() });

export const lineSchema = z.object({
  dish_id: z.string(),
  name: z.string(),
  quantity: z.number().int(),
  unit_price: z.number().int(),
  line_total: z.number().int(),
  veg_type: dishSchema.shape.veg_type,
  jain_friendly: z.boolean(),
  spice_level: z.number().int(),
  allergens: z.array(allergenSchema),
  prep_minutes: z.number().int(),
  kitchen_requests: z.array(askedRequestSchema).optional().describe('Asked of the kitchen for this dish. It answers after the order is placed and before it cooks.'),
});

export const cartSchema = z.object({
  restaurant: restaurantCardSchema.nullable(),
  items: z.array(lineSchema),
  item_count: z.number().int(),
  total: z.number().int().describe('Sum of the items in rupees. The data has no fees or taxes.'),
  asked_for: askedForSchema.optional().describe('Rules asked for in this order, on top of the profile'),
});

export const deliverySchema = z.object({
  eta_minutes: z.number().int(),
  prep_minutes: z.number().int().describe('Longest preparation time in the cart'),
  travel_minutes: z.number().int(),
  distance_km: z.number().describe('Straight line'),
  measured_to: z.enum(['address', 'city_middle']),
  address: z.string().nullable(),
});

export const receiptCheckSchema = z.object({
  rule: z.enum(['diet', 'allergens', 'open', 'total', 'eta']),
  passed: z.boolean(),
  says: z.string().describe('The result in one sentence'),
  based_on: z.string().describe('The data it rests on'),
});

/** Built by code from the data. A receipt that has a failed check is never given a confirmation id. */
export const receiptSchema = z.object({
  restaurant: restaurantCardSchema,
  items: z.array(lineSchema),
  total: z.number().int(),
  delivery: deliverySchema,
  asked_for: askedForSchema.optional().describe('Rules asked for in this order, on top of the profile'),
  checks: z.array(receiptCheckSchema),
  not_known: z.array(z.string()).describe('What the data cannot tell. Say this to the user.'),
  second_question: z.object({
    needed: z.boolean().describe('True when place_order will ask once more before it orders'),
    reasons: z.array(z.string()),
  }),
});

export const previewSchema = z.object({
  confirmation_id: z.string(),
  expires_at: z.string(),
  receipt: receiptSchema,
});

export const ORDER_STATUSES = [
  'PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED',
] as const;

/** What status.ts works out from the clock. */
export const progressSchema = z.object({
  status: z.enum(ORDER_STATUSES),
  next_status: z.enum(ORDER_STATUSES).nullable(),
  seconds_to_next: z.number().int().nullable(),
  can_cancel: z.boolean(),
});

export const orderSchema = progressSchema.extend({
  order_id: z.string(),
  placed_at: z.string(),
  status_history: z.array(z.object({
    status: progressSchema.shape.status,
    reached_at: z.iso.datetime(),
  })).optional().describe('Statuses already reached, in order, with their UTC transition times'),
  restaurant: z.object({ restaurant_id: z.string(), name: z.string() }),
  items: z.array(z.object({
    dish_id: z.string(), name: z.string(), quantity: z.number().int(), unit_price: z.number().int(),
  })),
  total: z.number().int(),
  eta_minutes: z.number().int(),
  address: z.string().nullable(),
  simulated: z.literal(true).describe('The status comes from a simulator that runs faster than real life'),
  ...orderPromiseSchema.partial().shape,
  help_url: z.string().optional().describe('The page where the user can say that something came wrong'),
});

export type RestaurantCard = z.infer<typeof restaurantCardSchema>;
export type DishCard = z.infer<typeof dishCardSchema>;
export type Line = z.infer<typeof lineSchema>;
export type Cart = z.infer<typeof cartSchema>;
export type Delivery = z.infer<typeof deliverySchema>;
export type ReceiptCheck = z.infer<typeof receiptCheckSchema>;
export type Receipt = z.infer<typeof receiptSchema>;
export type Preview = z.infer<typeof previewSchema>;
export type OrderStatus = (typeof ORDER_STATUSES)[number];
export type Progress = z.infer<typeof progressSchema>;
export type Order = z.infer<typeof orderSchema>;
export type OrderStatusHistory = NonNullable<Order['status_history']>;
