import type { Case, CaseInput, KitchenRequest, OrderPromise, OrderStatusHistory, Receipt } from '@/contract';

export const SIMULATED_REFUND = 'Simulated refund. No money was taken, so none is paid back.';
export const NO_SUPPORT_TEAM = 'This demo has no support team. Here is the file a person would receive.';
export const FOOD_SAFETY = 'Do not eat it. If you are having a reaction, call 112.';

export type FrozenFacts = {
  receipt: Receipt;
  placed_at: string;
  approved_at: string;
  status_history: OrderStatusHistory;
  kitchen_requests: KitchenRequest[];
  choice: OrderPromise['choice'];
};

export type Portion = { line: number; quantity: number };
export type CaseDecision = Pick<Case, 'rule' | 'result' | 'amount' | 'evidence' | 'says'> & {
  portions: Portion[];
  request_id?: string;
  already_decided?: true;
};
type Previous = { portions: Portion[]; refunded: number; refundsRecently: number };
type Item = { index: number; line: Receipt['items'][number] };
type Rule = 1 | 2 | 3 | 4 | 5 | 6 | 7;

const normalize = (name: string) => name.normalize('NFC').trim().toLocaleLowerCase('en');
const evidence = (says: string, at: string | null = null) => ({ says, at });

function lineOf(facts: FrozenFacts, dish: string | undefined): Item | undefined {
  if (!dish) return;
  const matches = facts.receipt.items
    .map((line, index) => ({ line, index }))
    .filter(({ line }) => line.dish_id === dish || normalize(line.name) === normalize(dish));
  return matches.length === 1 ? matches[0] : undefined;
}

function portionsLeft(item: Item, used: Portion[]): number {
  return item.line.quantity - used.reduce((total, portion) => total + (portion.line === item.index ? portion.quantity : 0), 0);
}

function person(rule: Rule, says: string, facts: CaseDecision['evidence'] = []): CaseDecision {
  return { rule, evidence: facts, result: 'with_a_person', amount: 0, says: `${says} ${NO_SUPPORT_TEAM}`, portions: [] };
}

function simulate(
  decision: Omit<CaseDecision, 'amount' | 'result' | 'says'>, amount: number, prior: Previous, forSafety = false,
): CaseDecision {
  const first = forSafety ? `${FOOD_SAFETY}\n` : '';
  if (amount <= 0 || prior.refundsRecently >= 2) {
    const reason = amount <= 0 ? 'The bill has no amount left for a simulated refund.'
      : 'A person would decide this refund because two simulated refunds were recorded in the last 30 days.';
    return {
      ...decision, result: 'with_a_person', amount: 0,
      says: `${first}${reason} ${NO_SUPPORT_TEAM}`,
    };
  }
  return {
    ...decision, result: 'refund_simulated', amount,
    says: `${first}₹${amount}. ${SIMULATED_REFUND}${forSafety ? `\n${NO_SUPPORT_TEAM}` : ''}`,
  };
}

function promisedRequest(facts: FrozenFacts, report: CaseInput) {
  if (report.request_id) return facts.kitchen_requests.find(({ id }) => id === report.request_id);
  const item = lineOf(facts, report.dish);
  const requests = facts.kitchen_requests.filter(({ dish_id }) => dish_id === item?.line.dish_id);
  return requests.length === 1 ? requests[0] : undefined;
}

function byPortion(facts: FrozenFacts, report: CaseInput, prior: Previous, rule: 1 | 2 | 3 | 4, request?: KitchenRequest): CaseDecision {
  const item = lineOf(facts, report.dish ?? request?.dish);
  if (!item || (request && request.dish_id !== item.line.dish_id)) {
    return person(7, 'The frozen bill does not identify one matching dish.', [evidence('The reported dish could not be matched to a single line on the bill.', facts.placed_at)]);
  }
  const quantity = report.quantity ?? 1;
  const notes = [evidence(`The bill has ${item.line.quantity} × ${item.line.name} at ₹${item.line.unit_price} per portion.`, facts.placed_at)];
  if (request) notes.push(evidence(`“${request.text}” received ${request.answer === 'can_do' ? 'Can do' : 'Can’t do'}.`, request.answered_at));
  if (quantity > item.line.quantity) return person(7, 'The number reported is greater than the number on the bill.', notes);
  if (quantity > portionsLeft(item, prior.portions)) {
    return { ...person(7, 'A decision already covers one or more of those portions.', notes), already_decided: true };
  }

  const decision = { rule, evidence: notes, portions: [{ line: item.index, quantity }], ...(request && { request_id: request.id }) };
  if (rule === 4) {
    const at = facts.choice!.at;
    notes.push(evidence('You chose Cook it as it is after the kitchen said it could not follow the request.', at));
    const when = new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short',
    }).format(new Date(at));
    return { ...decision, result: 'shown_only', amount: 0, says: `You chose Cook it as it is on ${when} IST after the kitchen said it could not follow the request.` };
  }
  return simulate(decision, Math.min(quantity * item.line.unit_price, facts.receipt.total - prior.refunded), prior);
}

function againstRules(facts: FrozenFacts, prior: Previous): CaseDecision {
  const notes = [evidence(`The whole frozen bill totals ₹${facts.receipt.total}.`, facts.placed_at)];
  for (const check of facts.receipt.checks) {
    if (check.rule === 'diet' || check.rule === 'allergens') notes.push(evidence(check.says, facts.placed_at));
  }
  const portions = facts.receipt.items.flatMap((line, index) => {
    const left = portionsLeft({ line, index }, prior.portions);
    return left > 0 ? [{ line: index, quantity: left }] : [];
  });
  return simulate({ rule: 5, evidence: notes, portions }, facts.receipt.total - prior.refunded, prior, true);
}

function late(facts: FrozenFacts): CaseDecision {
  const delivered = facts.status_history.find(({ status }) => status === 'DELIVERED');
  const promised = new Date(Date.parse(facts.placed_at) + facts.receipt.delivery.eta_minutes * 60_000).toISOString();
  const notes = [evidence(`The frozen bill estimated ${facts.receipt.delivery.eta_minutes} minutes.`, promised)];
  if (!delivered) return person(6, 'The order clock has no delivery time to compare.', notes);
  notes.push(evidence('The order clock shows delivery at this time.', delivered.reached_at));
  if (Date.parse(delivered.reached_at) > Date.parse(promised)) {
    return person(6, 'The order clock shows delivery after the time on the bill.', notes);
  }
  return { rule: 6, evidence: notes, result: 'shown_only', amount: 0, says: 'The order clock shows delivery by the time on the bill.', portions: [] };
}

/** Decides from the evidence as it stood at delivery. The caller saves the decision and reserves the covered portions together. */
export function putRight(facts: FrozenFacts, report: CaseInput, prior: Previous): CaseDecision {
  switch (report.kind) {
    case 'missing': return byPortion(facts, report, prior, 1);
    case 'wrong_dish': return byPortion(facts, report, prior, 2);
    case 'request_not_followed': {
      const request = promisedRequest(facts, report);
      if (request?.answer === 'can_do') return byPortion(facts, report, prior, 3, request);
      if (request?.answer === 'cannot' && facts.choice?.chose === 'cook_as_it_is') return byPortion(facts, report, prior, 4, request);
      return person(7, 'The order record does not have a matching accepted request or a Cook it choice.');
    }
    case 'against_my_rules': return againstRules(facts, prior);
    case 'late': return late(facts);
    case 'other': return person(7, 'The bill, kitchen answers and order clock cannot establish what happened to the food.');
  }
}
