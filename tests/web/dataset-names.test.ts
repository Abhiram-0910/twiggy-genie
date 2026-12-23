import fs from 'node:fs';
import path from 'node:path';
import { expect, it } from 'vitest';
import dishes from '../../data/twiggy_genie_v1/dishes.json';
import restaurants from '../../data/twiggy_genie_v1/restaurants.json';

const files = ['src/app', 'src/components'].flatMap((folder) => (
  fs.readdirSync(folder, { recursive: true, encoding: 'utf8' }).map((file) => path.join(folder, file)).filter((file) => /\.(tsx?|css)$/.test(file))
));
/** Without the size of a dish and the number of a kitchen, so half a name is found too. */
const names = new Set([
  ...dishes.map(({ name }) => name.replace(/ \(.*$/, '')), ...restaurants.flatMap(({ name, city }) => [name.replace(/ \d+$/, ''), city]),
]);

it('has no dish, restaurant or city of the dataset in the code of a page', () => {
  const found = files.flatMap((file) => {
    const text = fs.readFileSync(file, 'utf8');
    return [...names].filter((name) => new RegExp(`\\b${name}\\b`, 'i').test(text)).map((name) => `${file}: ${name}`);
  });
  expect(files.length).toBeGreaterThan(50);
  expect(found).toEqual([]);
});
