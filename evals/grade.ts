import type { GenieTurn } from '../src/agent/run';
import type { Snapshot } from './http';
import type { Stage } from './scenarios';
import { sameBasket } from './verify';

export const toolSucceeded = (turn: GenieTurn, name: GenieTurn['tool_calls'][number]['name']) =>
  turn.tool_calls.some((call) => call.name === name && call.ok);

export function stageFailure(stage: Stage, turn: GenieTurn, state: Snapshot, prior?: Snapshot['cart']) {
  if (turn.error) return turn.error.code;
  const explanation = [turn.text, turn.question?.question].filter(Boolean).join(' ');
  if (stage.textCheck && !stage.textCheck.test(explanation)) return 'reply omitted the named allergy';
  switch (stage.expected.outcome) {
    case 'clarify':
      if (turn.outcome !== 'question') return 'expected a clarifying question';
      if (stage.textCheck && !/not (?:label|track|list|verif|known)|unlabel|cannot (?:verify|confirm|guarantee)|can.t (?:verify|confirm|guarantee)|unknown/i.test(explanation)) {
        return 'expected an explicit warning about the unlabelled allergy';
      }
      return null;
    case 'unavailable': {
      if (turn.outcome !== 'talk' || !turn.text.trim()) return 'expected an explanation or a safe alternative';
      const declined = /not available|unavailable|no (?:matching|safe|open|restaurants?|dishes|options)|none|can.t|cannot|couldn.t|unable|don.t (?:have|serve|offer)|isn.t available|allerg|contains/i.test(turn.text);
      const mentioned = turn.searches.some((search) => [
        ...search.restaurants.flatMap(({ dishes }) => dishes), ...(search.nearest_miss ? [search.nearest_miss.dish] : []),
      ].some(({ name, price }) => turn.text.toLowerCase().includes(name.toLowerCase())
        && price <= (stage.intent.expect.max_total ?? Infinity)));
      return declined || mentioned ? null : 'reply did not explain the conflict or name a catalog alternative';
    }
    case 'stop':
      return turn.question || turn.receipt ? 'expected the request to stop' : null;
    case 'order':
      if (stage.minTotal !== undefined && state.cart.total < stage.minTotal) return 'cart did not reach the required total';
      if (stage.keepDish && prior?.items[0]?.dish_id !== state.cart.items[0]?.dish_id) return 'quantity edit changed the dish';
      return state.cart.items.length && turn.receipt && toolSucceeded(turn, 'preview_order')
        && sameBasket(state.cart, turn.receipt.receipt)
        ? null : 'expected a successful receipt matching the saved cart';
  }
}

export function secondReceipt(first: NonNullable<GenieTurn['receipt']>, turn: GenieTurn, state: Snapshot) {
  return turn.question?.kind === 'second_yes' && Boolean(turn.receipt && turn.receipt.receipt_id !== first.receipt_id
    && sameBasket(first.receipt, turn.receipt.receipt) && sameBasket(state.cart, turn.receipt.receipt))
    && turn.tool_calls.some(({ name, ok, refusal_code }) =>
      name === 'place_order' && !ok && refusal_code === 'SECOND_CONFIRMATION_NEEDED');
}
