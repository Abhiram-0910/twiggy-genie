import type { City, DeliveryPoint, Point, Profile, Restaurant } from '@/contract';
import { TRAVEL_DISTANCE_MULTIPLIER, TRAVEL_SPEED_KMH } from '@/contract/policy';

const EARTH_RADIUS_KM = 6371;
const radians = (degrees: number) => degrees * Math.PI / 180;

export function distanceKm(from: Point, to: Point): number {
  const latitude = radians(to.lat - from.lat);
  const longitude = radians(to.lng - from.lng);
  const a = Math.sin(latitude / 2) ** 2
    + Math.cos(radians(from.lat)) * Math.cos(radians(to.lat)) * Math.sin(longitude / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(Math.min(1, a)));
}

export function deliveryPoint(
  restaurants: Restaurant[], profile: Pick<Profile, 'city' | 'address'>, city: City = profile.city,
): DeliveryPoint {
  const address = profile.address;
  if (city === profile.city && address && address.lat !== null && address.lng !== null) {
    return { lat: address.lat, lng: address.lng, source: 'address' };
  }

  const inCity = restaurants.filter((restaurant) => restaurant.city === city);
  if (!inCity.length) throw new RangeError(`Cannot calculate a midpoint without restaurants in ${city}.`);
  const sum = inCity.reduce(
    (point, { lat, lng }) => ({ lat: point.lat + lat, lng: point.lng + lng }),
    { lat: 0, lng: 0 },
  );
  return { lat: sum.lat / inCity.length, lng: sum.lng / inCity.length, source: 'city_middle' };
}

export function travelMinutes(km: number): number {
  return Math.ceil(km * TRAVEL_DISTANCE_MULTIPLIER / TRAVEL_SPEED_KMH * 60);
}

export function etaMinutes(prepMinutes: number[], travel: number): number {
  return Math.max(...prepMinutes) + travel;
}
