import { describe, expect, it } from 'vitest';
import type { Cart, Profile } from '@/contract';
import { clarification } from '@/agent/clarify';
import { catalog } from '@/server/catalog';

const kitchen = catalog.restaurants.find(({ city, name }) => city === 'Bengaluru' && / \d+$/.test(name))!;
const elsewhere = catalog.restaurants.find(({ city, name }) => city !== 'Bengaluru'
  && !catalog.restaurants.some((row) => row.city === 'Bengaluru' && row.name === name))!;
const profile: Profile = { city: 'Bengaluru', diet: 'nonveg', allergens: [], unlabelled_allergies: [], budget: null, address: null };
const empty: Cart = { restaurant: null, items: [], item_count: 0, total: 0 };
const ask = (message: string) => clarification(message, profile, empty);

describe('the question about a restaurant that does not exist', () => {
  it.each([
    'get me biryani from a good restaurant', 'I want something spicy from a South Indian restaurant', 'order a dosa from Bengaluru',
    'order a dosa from Bangalore', 'order from the first one', 'get me the second dish from the list', 'I want a dosa from the menu',
    'order dosa from any veg restaurant', 'get dinner from the best rated restaurant', 'order from the same restaurant as last time',
    'Get me a mild Rava Upma from the same restaurant.', 'order from my last order', 'I want 2 idlis from there and a coffee',
    'order the usual from yesterday', 'get me something hot from this restaurant', 'I want a dosa from the cheapest kitchen',
    'get food from the closest place', 'order dinner from home', 'I want paneer from South Indian or North Indian',
  ])('does not take a description for a name: %s', (message) => {
    expect(ask(message)).toBeNull();
  });

  it.each([
    `order a dosa from ${kitchen.name}`, `order a dosa from ${kitchen.name} and make it spicy`, `order a dosa from ${kitchen.name} tonight`,
    `get two dosas from ${kitchen.name.toLowerCase()} with extra chutney`, `order a dosa from the ${kitchen.name.replace(/ \d+$/, '')} restaurant`,
  ])('finds the kitchen when more words follow: %s', (message) => {
    expect(ask(message)?.kind).not.toBe('restaurant');
  });

  it.each([
    ['order a pizza from Dominos', 'Dominos'], ['order a pizza from dominos', 'dominos'], ['order something from Truffles tonight', 'Truffles'],
    ['I want a dosa from Moon Restaurant 999.', 'Moon Restaurant 999'], [`order a dosa from ${elsewhere.name}`, elsewhere.name],
    [`order a dosa from ${kitchen.name}999`, `${kitchen.name}999`],
  ])('still asks for a name that is not there: %s', (message, name) => {
    expect(ask(message)).toEqual({ kind: 'restaurant', name });
  });
});

describe('the question which dish to change', () => {
  it.each(['get me a kadai paneer and make it spicy', 'I want a dosa, then make it two'])('is not asked when the message names the dish: %s', (message) => {
    expect(ask(message)).toBeNull();
  });
  it.each(['make it two', 'please make it spicy', 'ok, change it to three'])('is asked when it does not: %s', (message) => {
    expect(ask(message)).toEqual({ kind: 'item' });
  });
});
