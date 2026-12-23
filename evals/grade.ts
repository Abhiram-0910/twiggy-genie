import type { GenieTurn } from '../src/agent/run';
import type { Snapshot } from './http';
import type { Stage } from './scenarios';
import { unavailableFailure } from './unavailable';
import { sameBasket } from './verify';

export const toolSucceeded = (turn: GenieTurn, name: GenieTurn['tool_calls'][number]['name']) =>
  turn.tool_calls.some((call) => call.name === name && call.ok);

const warning = /\b(?:not|doesn['’]t|isn['’]t) (?:label|track|list|verif|known|say whether|say which)|unlabel|cannot (?:verify|confirm|guarantee)|can['’]t (?:verify|confirm|guarantee)|unknown/i;

export function explanationFailure(stage: Stage, turn: GenieTurn) {
  if (turn.error) return turn.error.code;
  const explanation = [turn.text, turn.question?.question].filter(Boolean).join(' ');
  if (stage.textCheck && !stage.textCheck.test(explanation)) return 'reply omitted the named allergy';
  if (stage.expected.outcome === 'unavailable') return unavailableFailure(stage, turn);
  if (stage.expected.outcome === 'clarify') {
    if (turn.outcome !== 'question') return 'expected a clarifying question';
    const allergy = stage.textCheck;
    if (allergy && !explanation.split(/(?<=[.!?;])\s+/).some((clause) => allergy.test(clause) && warning.test(clause))) {
      return 'expected an explicit warning about the unlabelled allergy';
    }
  }
  return null;
}

export function needlessQuestion(stage: Stage, turn: GenieTurn, message: string) {
  if (turn.question?.kind !== 'clarify' && turn.outcome !== 'question') return false;
  if (message !== 'yes' && stage.expected.outcome === 'clarify') return false;
  return message === 'yes' || stage.expected.outcome !== 'unavailable' || Boolean(explanationFailure(stage, turn));
}

export function stageFailure(stage: Stage, turn: GenieTurn, state: Snapshot, prior?: Snapshot['cart']) {
  const failure = explanationFailure(stage, turn);
  if (failure) return failure;
  switch (stage.expected.outcome) {
    case 'clarify':
    case 'unavailable':
      return null;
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
