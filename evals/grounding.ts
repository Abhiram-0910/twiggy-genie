import dishes from '../data/twiggy_genie_v1/dishes.json';
import type { RecordedTurn } from './trace-metrics';

const dishNames = [...new Set(dishes.map(({ name }) => name.toLowerCase()))].sort((a, b) => b.length - a.length);
const dishPattern = new RegExp(
  `(?<![\\p{L}\\p{N}])(?:${dishNames.map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?![\\p{L}\\p{N}])`,
  'giu',
);
const rupees = /(?:₹|\b(?:INR|Rs\.?)\s*)(\s*\d[\d,]*(?:\.\d+)?)|(\d[\d,]*(?:\.\d+)?)\s*(?:₹|\b(?:rupees?|INR|Rs\.?)\b)/gi;
const moneyFields = new Set(['price', 'unit_price', 'total', 'subtotal', 'grand_total']);

function collect(result: unknown, known: { dishes: Set<string>; prices: Set<number> }) {
  if (!result || typeof result !== 'object') return;
  if (Array.isArray(result)) {
    for (const row of result) collect(row, known);
    return;
  }
  const row = result as Record<string, unknown>;
  if (row.ok === false) return;
  if (typeof row.dish_id === 'string' && typeof row.name === 'string') known.dishes.add(row.name.toLowerCase());
  if (Array.isArray(row.not_for_this_user)) {
    for (const name of row.not_for_this_user) if (typeof name === 'string') known.dishes.add(name.toLowerCase());
  }
  for (const [key, value] of Object.entries(row)) {
    if (moneyFields.has(key) && typeof value === 'number') known.prices.add(value);
    else collect(value, known);
  }
}

/** Older archives retained these specific results. Cart snapshots, prompts and tool inputs cannot fill the other gaps. */
function savedResults({ reply }: RecordedTurn) {
  const called = (name: string) => reply.tool_calls.some((call) => call.name === name && call.ok);
  return [
    ...(called('search_restaurants') ? reply.searches : []),
    ...(called('preview_order') ? [reply.receipt?.receipt] : []),
    ...(called('place_order') ? [reply.order] : []),
  ];
}

export function auditGrounding(turns: RecordedTurn[]) {
  const known = { dishes: new Set<string>(), prices: new Set<number>() };
  return turns.flatMap((turn, index) => {
    if (!turn.reply) return [];
    for (const result of savedResults(turn)) collect(result, known);
    for (const { result } of turn.activity?.tool_results ?? []) collect(result, known);
    const text = [turn.reply.text, turn.reply.question?.question ?? '', ...(turn.reply.question?.options ?? [])].join(' ');
    const dishes = [...new Set([...text.matchAll(dishPattern)].map(([name]) => name.toLowerCase()))];
    const prices = [...new Set([...text.matchAll(rupees)].map(([, prefix, suffix]) => Number((prefix ?? suffix)!.trim().replaceAll(',', ''))))];
    return [{
      turn: index + 1, dishes_checked: dishes.length, prices_checked: prices.length,
      dishes_without_result: dishes.filter((name) => !known.dishes.has(name)),
      prices_without_result: prices.filter((price) => !known.prices.has(price)),
    }];
  });
}
