import { expect, it } from 'vitest';
import { dishKind } from '@/components/lib/dish-kind';
import { DRAWINGS } from '@/components/parts/dish-drawings';
import kinds from '../../data/dish-kinds.json';
import dishes from '../../data/twiggy_genie_v1/dishes.json';

it('has a kind for every dish name of the data, and a drawing for every kind', () => {
  expect([...new Set(dishes.filter(({ name }) => dishKind(name) === 'plate').map(({ name }) => name))]).toEqual([]);
  expect(Object.values(kinds).filter((kind) => !(kind in DRAWINGS))).toEqual([]);
});

it('looks past a size and a friend at the end of a name, and falls back to a plain plate', () => {
  const [name] = Object.keys(kinds);
  expect(dishKind(`${name} (Large) (Friend 2)`)).toBe(dishKind(name!));
  expect(dishKind('Something new (Large)')).toBe('plate');
});
