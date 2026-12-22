import { expect, it } from 'vitest';
import restaurants from '../../data/twiggy_genie_v1/restaurants.json';
import type { Profile, Restaurant } from '@/contract';
import { deliveryPoint, distanceKm, etaMinutes, travelMinutes } from '@/domain/eta';

const catalog = restaurants as Restaurant[];
const profile: Pick<Profile, 'city' | 'address'> = { city: 'Bengaluru', address: null };

it('uses unrounded great-circle distance and remains finite at antipodes', () => {
  const origin = { lat: 0, lng: 0 };
  expect(distanceKm(origin, origin)).toBe(0);
  expect(distanceKm(origin, { lat: 0, lng: 1 })).toBeCloseTo(111.19492664455873, 9);
  expect(distanceKm(origin, { lat: 0, lng: 180 })).toBeCloseTo(20_015.086796020572, 8);
  expect(distanceKm({ lat: 0, lng: 179 }, { lat: 0, lng: -179 })).toBeCloseTo(222.38985328911747, 8);
});

it('uses full address coordinates for the profile city, including zero', () => {
  const address = { text: 'Prime meridian', lat: 0, lng: 0 };
  expect(deliveryPoint(catalog, { ...profile, address })).toEqual({ lat: 0, lng: 0, source: 'address' });
});

it('uses the mean of all 20 city restaurants for missing or partial coordinates', () => {
  const midpoint = deliveryPoint(catalog, profile);
  expect(midpoint.source).toBe('city_middle');
  expect(midpoint.lat).toBeCloseTo(12.9680135, 9);
  expect(midpoint.lng).toBeCloseTo(77.587095, 9);
  for (const address of [{ text: 'Bengaluru', lat: 12.97, lng: null }, { text: 'Bengaluru', lat: null, lng: 77.59 }]) {
    expect(deliveryPoint(catalog, { ...profile, address })).toEqual(midpoint);
  }
  expect(deliveryPoint(catalog.filter((restaurant) => restaurant.is_open), profile)).not.toEqual(midpoint);
});

it('uses the searched city midpoint instead of the home address for another city', () => {
  const address = { text: 'Bengaluru', lat: 12.97, lng: 77.59 };
  const point = deliveryPoint(catalog, { ...profile, address }, 'Mumbai');
  expect(point).toEqual(deliveryPoint(catalog, { city: 'Mumbai', address: null }));
  expect(point.source).toBe('city_middle');
});

it('cannot produce a city midpoint from an empty restaurant set', () => {
  expect(() => deliveryPoint([], profile)).toThrow(RangeError);
});

it('rounds travel up and uses the longest preparation time', () => {
  expect(travelMinutes(0)).toBe(0);
  expect(travelMinutes(1)).toBe(4);
  expect(travelMinutes(2)).toBe(7);
  expect(etaMinutes([10, 25, 16], travelMinutes(2))).toBe(32);
});
