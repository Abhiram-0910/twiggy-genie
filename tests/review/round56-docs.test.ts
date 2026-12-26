import { expect, it } from 'vitest';
import { findDoc } from '@/content/site/docs';
import { catalog } from '@/server/catalog';

const page = (slug: string) => {
  const doc = findDoc([slug]);
  if (!doc) throw new Error(`Missing documentation page ${slug}`);
  return JSON.stringify(doc);
};

it.fails('the token example connects to the port started by the quickstart', () => {
  const quickstart = page('quickstart');
  const port = quickstart.match(/PORT=(\d+)/)?.[1];
  expect(port).toBeDefined();
  expect(page('get-a-token')).toContain(`127.0.0.1:${port}/api/eval/token`);
});

it.fails('describes a guest bearer as reusable through an MCP order journey', () => {
  expect(page('get-a-token')).not.toContain('single-use bearer token');
});

it.fails('counts separately priced duplicate dish names against the catalogue', () => {
  const names = new Map<string, Set<number>>();
  for (const { restaurant_id, name, price } of catalog.dishes) {
    const key = JSON.stringify([restaurant_id, name]);
    const prices = names.get(key) ?? new Set<number>();
    prices.add(price);
    names.set(key, prices);
  }
  const distinctPrices = [...names.values()].filter((prices) => prices.size > 1).length;
  expect(page('questions-and-problems')).toContain(`${distinctPrices} duplicate dish names`);
});
