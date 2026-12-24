import { expect, it } from 'vitest';
import { namedDishes } from '@/agent/named';
import type { Profile } from '@/contract';

const profile = (over: Partial<Profile>): Profile => ({ city: 'Delhi', diet: 'nonveg', allergens: [], unlabelled_allergies: [], budget: null, address: null, ...over });

it.each<[string, Partial<Profile>, string[]]>([
  ['egg fried rice please', { allergens: ['egg'] }, ['egg fried rice: Not for you: it contains egg']],
  ['I want prawn curry', { city: 'Chennai', allergens: ['shellfish'] }, ['prawn curry: Not for you: it contains shellfish']],
  ['chicken biryani for two', {}, ['chicken biryani: not sold in Delhi']],
  ['order 10 paneer biryanis for the office', { city: 'Pune' }, ['paneer biryani: not sold in Pune']],
  ['chicken biryani for two', { city: 'Mumbai' }, []],
  ['a Mysore Masala Dosa', { city: 'Bengaluru', diet: 'veg' }, []],
  ['something spicy under 300', {}, []],
])('%s', (message, over, expected) => {
  expect(namedDishes(message, profile(over), null).impossible).toEqual(expected);
});

it('counts a food that is only named in the chat', () => {
  expect(namedDishes('egg fried rice', profile({}), { diet: null, allergens: ['egg'], unlabelled_allergies: [] }).impossible).toHaveLength(1);
  expect(namedDishes('egg fried rice', profile({}), null).impossible).toEqual([]);
});
