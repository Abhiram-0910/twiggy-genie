import { createHash } from 'node:crypto';
import { type Profile, refuse } from '@/contract';
import { ASK_AGAIN_ABOVE, CONFIRMATION_MINUTES } from '@/contract/policy';

export { ASK_AGAIN_ABOVE, CONFIRMATION_MINUTES };

/** Everything the user said yes to. If one part differs later, the hash differs and the yes no longer counts. */
export type Previewed = {
  cartVersion: number;
  lines: { dish_id: string; quantity: number; unit_price: number }[];
  profile: Profile;
};

export function fingerprint({ cartVersion, lines, profile }: Previewed): string {
  const parts = [
    cartVersion,
    lines.map((line) => [line.dish_id, line.quantity, line.unit_price]).sort(),
    [profile.city, profile.diet, [...profile.allergens].sort(), [...profile.unlabelled_allergies].sort(), profile.budget],
    profile.address && [profile.address.text, profile.address.lat, profile.address.lng],
  ];
  return createHash('sha256').update(JSON.stringify(parts)).digest('hex');
}

/** A big or over-budget order needs a second yes. */
export function secondQuestion(total: number, budget: number | null): { needed: boolean; reasons: string[] } {
  const reasons: string[] = [];
  if (total > ASK_AGAIN_ABOVE) reasons.push(`The total of ${total} rupees is above ${ASK_AGAIN_ABOVE} rupees.`);
  if (budget !== null && total > budget) reasons.push(`The total of ${total} rupees is above your budget of ${budget} rupees.`);
  return { needed: reasons.length > 0, reasons };
}

export type StoredConfirmation = {
  fingerprint: string;
  max_total: number | null;
  stage: number;
  expires_at: Date;
  used_at: Date | null;
  order_id: string | null;
};

type Current = { fingerprint: string; total: number; budget: number | null; now: Date };

/**
 * Decides what a confirmation id may do now. "Used" is checked before "changed", because a finished order
 * empties the cart and the caller must learn that the order exists, not that the cart changed.
 */
export function decide(stored: StoredConfirmation | undefined, current: Current) {
  if (!stored) return refuse('CONFIRMATION_INVALID', 'Open a new receipt before confirming this order.');
  if (stored.used_at) {
    return stored.order_id
      ? refuse('CONFIRMATION_USED', `This confirmation already placed order ${stored.order_id}. No second order was made.`, { order_id: stored.order_id })
      : refuse('CONFIRMATION_USED', 'This confirmation led to a second question and is used up. Preview the order again.');
  }
  if (current.now >= stored.expires_at) {
    return refuse('CONFIRMATION_EXPIRED', `A confirmation is valid for ${CONFIRMATION_MINUTES} minutes. Preview the order again.`);
  }
  if (stored.fingerprint !== current.fingerprint) {
    return refuse('CART_CHANGED', 'The cart, a price or the profile changed after the preview. Preview the order again.');
  }
  if (stored.max_total !== null && current.total > stored.max_total) {
    return refuse('OVER_LIMIT', `The total of ${current.total} rupees is above the limit of ${stored.max_total} rupees.`);
  }
  const second = secondQuestion(current.total, current.budget);
  if (second.needed && stored.stage < 2) return { ok: true as const, action: 'ask_again' as const, reasons: second.reasons };
  return { ok: true as const, action: 'order' as const };
}
