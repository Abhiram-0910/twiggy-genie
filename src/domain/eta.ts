import type { City, DeliveryPoint, Point, Profile, Restaurant } from '@/contract';

// Contract stub. Owner: Codex. Rules in docs/core-contract.md, section 5.
export function distanceKm(_from: Point, _to: Point): number {
  throw new Error('eta.ts is not written yet');
}

export function deliveryPoint(
  _restaurants: Restaurant[], _profile: Pick<Profile, 'city' | 'address'>, _city?: City,
): DeliveryPoint {
  throw new Error('eta.ts is not written yet');
}

export function travelMinutes(_km: number): number {
  throw new Error('eta.ts is not written yet');
}

export function etaMinutes(_prepMinutes: number[], _travel: number): number {
  throw new Error('eta.ts is not written yet');
}
