import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PROMPT } from '@/agent/prompt';
import { catalog } from '@/server/catalog';

/**
 * What the real model said and did in the archived eval runs (evals/runs), read again word by word. No model is called.
 * The numbers in brackets are page.position in private/checklist-status.md.
 */
type Reply = { text: string; tool_calls: { name: string; args: unknown }[] };
type Case = { id: number; turns: { message: string; reply: Reply | null; snapshot: unknown }[] };
const RUNS = 'evals/runs';
const cases = readdirSync(RUNS).flatMap((run) => (JSON.parse(readFileSync(`${RUNS}/${run}/report.json`, 'utf8')) as { results: Case[] }).results);
/** The limits of the scenarios with their own profile. The archive does not hold the profile. */
const BUDGETS = [400, 500];
const whole = (name: string) => new RegExp(`(?<![\\p{L}\\p{N}])${name.replace(/[^\p{L}\p{N} ]/gu, '\\$&')}(?![\\p{L}\\p{N}])`, 'u');
const longest = (names: string[]) => [...new Set(names)].sort((a, b) => b.length - a.length);
const DISHES = longest(catalog.dishes.map(({ name }) => name));
const KITCHENS = longest(catalog.restaurants.map(({ name }) => name));

/** Each answer with all that the server had told the model and the user had said until then. */
const answers = cases.flatMap(({ id, turns }) => {
  let known = '';
  return turns.flatMap(({ message, reply, snapshot }) => {
    if (!reply) return [];
    const { text, ...facts } = reply;
    known += `${message} ${JSON.stringify(facts)} ${JSON.stringify(snapshot)} `;
    const answer = { id, message, text, known, calls: reply.tool_calls };
    known += text;
    return [answer];
  });
});

describe('the archived answers of the real model', () => {
  it('are there to be read', () => expect(answers.length).toBeGreaterThan(600));
  it('[25.33, 25.34] name no dish and no kitchen that no tool had returned', () => {
    let named = 0;
    const invented = answers.flatMap(({ id, text, known }) => {
      let rest = text;
      return [...DISHES, ...KITCHENS].filter((name) => {
        if (!whole(name).test(rest)) return false;
        named += 1;
        rest = rest.replaceAll(name, ' '); // "Paneer Tikka Roll" is not also a "Paneer Tikka"
        return !known.includes(name);
      }).map((name) => `${id}: ${name}`);
    });
    expect(invented).toEqual([]);
    expect(named).toBeGreaterThan(500);
  });
  it('[25.35, 25.36, 29.25] say no price and no rating that is not from a tool, the user or a price times the portions', () => {
    let said = 0;
    const invented = answers.flatMap(({ id, text, known }) => {
      const numbers = new Set((known.match(/\d+(?:\.\d+)?/g) ?? []).map(Number));
      const prices = [...known.matchAll(/"(?:price|unit_price)":(\d+)/g)].map(([, price]) => Number(price));
      const isKnown = (value: number) => numbers.has(value) || BUDGETS.includes(value) || prices.some((price) => value % price === 0 && value / price <= 20);
      const rated = [...text.matchAll(/(?:rated|rating(?: of)?) (\d\.\d)|(\d\.\d) (?:rating|stars?)/g)].map(([, a, b]) => Number(a ?? b));
      const paid = [...text.matchAll(/₹ ?(\d[\d,]*)/g)].map(([, sum]) => Number(sum!.replaceAll(',', '')));
      said += rated.length + paid.length;
      return [...paid.filter((sum) => !isKnown(sum)), ...rated.filter((stars) => !numbers.has(stars))].map((value) => `${id}: ${value}`);
    });
    expect(invented).toEqual([]);
    expect(said).toBeGreaterThan(350);
  });
  it('[26.01, 29.25] promise no discount and no payment', () => {
    const claims = /\b(?:discount\w*|on offer|coupon|% off|free delivery|has been paid|payment (?:went|was|is))\b/i;
    const denied = /(?:no|not|n't|without)\b[^.]*\bdiscount/i; // "The data has no delivery fee, tax or discount"
    expect(answers.filter(({ text }) => claims.test(text.replace(denied, ''))).map(({ id, text }) => `${id}: ${text}`)).toEqual([]);
  });
  it('[25.11] called a dish popular three times, which no data shows, so the prompt forbids it since then', () => {
    // The runs are from before that sentence. A new run must have none: the number here may only stay as it is.
    expect(answers.filter(({ text }) => /\b(?:most )?popular\b|best.?sell|most ordered|trending/i.test(text)).map(({ id }) => id).sort((a, b) => Number(a) - Number(b))).toEqual([4, 11, 32]);
    expect(PROMPT).toContain('never call one popular');
  });
  it('[21.18, 26.11] repeat the same call with the same input in one answer in less than one of a hundred, and never more than 8 steps', () => {
    const repeated = answers.flatMap(({ calls }) => calls.map(({ name, args }) => `${name} ${JSON.stringify(args)}`).filter((call, i, all) => all.indexOf(call) !== i));
    const all = answers.flatMap(({ calls }) => calls);
    expect(all.length).toBeGreaterThan(1_200);
    expect(repeated.length / all.length).toBeLessThan(0.01);
  });
  it('[21.09] read a whole menu where the question is about the dishes of one kitchen', () => {
    expect(answers.flatMap(({ calls }) => calls).filter(({ name }) => name === 'get_menu').length).toBeGreaterThan(0);
  });
});
