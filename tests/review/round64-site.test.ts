import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { findDoc } from '@/content/site/docs';
import { readClientStatuses } from '@/content/site/client-status';
import { catalog } from '@/server/catalog';

const page = (slug: string) => readFileSync(`src/app/(web)/(site)/${slug}/page.tsx`, 'utf8');
const docs = (slug: string, origin?: string) => findDoc([slug], origin)!.doc;

it('gives Claude Code the current /mcp origin and a provider-supported project configuration', () => {
  const origin = 'http://127.0.0.1:3001';
  const sections = docs('claude-code', origin).sections;
  const terminal = sections.find(({ id }) => id === 'terminal-command')!.blocks.find((block) => block.type === 'code');
  const project = sections.find(({ id }) => id === 'project-config')!.blocks.find((block) => block.type === 'code');
  expect(terminal?.code).toContain(`claude mcp add --transport http twiggy "${origin}/mcp"`);
  expect(terminal?.code).toContain('--header "Authorization: Bearer $TWIGGY_TOKEN"');
  expect(JSON.parse(project!.code)).toEqual({
    mcpServers: { twiggy: { type: 'http', url: `${origin}/mcp`, headers: { Authorization: 'Bearer ${TWIGGY_TOKEN}' } } },
  });
  expect(JSON.stringify(docs('get-a-token', origin))).toContain(`${origin}/api/eval/token`);
});

it.fails('does not ask Claude Code users to type their real bearer into shell history', () => {
  const setup = docs('claude-code').sections.find(({ id }) => id === 'set-token')!;
  const code = setup.blocks.find((block) => block.type === 'code');
  expect(code?.code).not.toContain('export TWIGGY_TOKEN="<your-token>"');
});

it.fails('recognizes the Inspector as already tried when displaying client status', () => {
  expect(readClientStatuses().inspector).not.toBe('not tried yet');
});

it.fails('compares differently priced duplicate names with the number of repeated name groups', () => {
  const byName = new Map<string, number>();
  for (const dish of catalog.dishes) {
    const key = JSON.stringify([dish.restaurant_id, dish.name]);
    byName.set(key, (byName.get(key) ?? 0) + 1);
  }
  const groups = [...byName.values()].filter((count) => count > 1).length;
  expect(JSON.stringify(docs('questions-and-problems'))).toContain(`out of ${groups} repeated restaurant-dish`);
});

it.fails('uses the collection route for listing keys in the changelog', () => {
  expect(page('changelog')).not.toContain('GET/DELETE /api/tokens/{id}');
});

it.fails('explains that reset-mail counters can stay past 24 hours until another eligible request', () => {
  expect(page('privacy')).toMatch(/(?:cleanup|delet\w*).{0,100}(?:next|another) (?:eligible |password-reset )?request/i);
});

it.fails('describes the shorter allowed spoken closing question after an intervening question', () => {
  const voice = page('how-it-works').split('Voice confirmation rule:')[1]!;
  expect(voice).toMatch(/(?:after|following) (?:an? )?(?:intervening |another )?question/i);
});
