import { z } from 'zod';
import { allergyWords, type AskedFor, type Diet, dietSchema, dishIdSchema } from './catalog';
import { MAX_QUANTITY } from './policy';
import type { Line, RestaurantCard } from './shop';
import { requestListSchema } from './promise';

export { GROUP_HOURS, MAX_FRIENDS } from './policy';

/** Letters of any script, digits, space and . ' - only. The two invisible joiners are needed in Hindi and Telugu. */
const friendNameSchema = z.string().trim().min(1).max(40)
  .regex(/^[\p{L}\p{M}\p{N} .'\u200c\u200d-]+$/u, 'Use letters, digits, spaces, dots, hyphens and apostrophes only')
  .refine((name) => /\p{L}/u.test(name), 'Needs at least one letter');

/** Body of POST /api/group/join. */
export const joinInputSchema = z.strictObject({
  name: friendNameSchema,
  diet: dietSchema,
  allergens: allergyWords.default([]),
});
/** Body of PUT /api/group/friend/items: the new quantity, not how many more. 0 removes the dish. */
export const friendItemInputSchema = z.strictObject({
  dish_id: dishIdSchema,
  quantity: z.number().int().min(0).max(MAX_QUANTITY),
  kitchen_requests: requestListSchema.optional(),
});

/**
 * The part of the bill of one person. `label` is "Host" or "Friend 1" and is all that a model or an MCP client ever sees.
 * `name` is text of a stranger: only for the page, shown as text, never as HTML.
 */
export type PersonBill = { number: number; label: string; name: string | null; lines: Line[]; total: number };
export type FriendRules = Omit<AskedFor, 'diet'> & { diet: Diet };

type GroupCart<Person> = {
  restaurant: RestaurantCard;
  people: Person[];
  total: number;
  /** After this time the link and the friends' keys no longer work. The dishes stay in the cart of the host. */
  expires_at: string;
};
/** For the host. `rules` is null for the host, whose rules stand in GET /api/profile. */
export type HostGroup = GroupCart<PersonBill & { rules: FriendRules | null }>;
/** For a friend: this cart and the own rules. No profile, address, arrival time, budget or order of the host. */
export type FriendGroup = GroupCart<PersonBill> & { you: number; your_rules: FriendRules };

export type JoinInput = z.infer<typeof joinInputSchema>;
export type FriendItemInput = z.infer<typeof friendItemInputSchema>;
