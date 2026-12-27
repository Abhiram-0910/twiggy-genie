import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { GET as getCase } from '@/app/api/cases/[id]/route';
import { POST as disagree } from '@/app/api/cases/[id]/disagree/route';
import { GET as list, POST as report } from '@/app/api/orders/[id]/cases/route';
import { POST as feedback } from '@/app/api/orders/[id]/feedback/route';
import { GET as kitchenRecord } from '@/app/api/restaurants/[id]/kitchen-record/route';
import type { CaseInput, KitchenRequest } from '@/contract';
import { FOOD_SAFETY, NO_SUPPORT_TEAM, putRight, SIMULATED_REFUND, type FrozenFacts } from '@/domain/put-right';
import { addToCart } from '@/server/cart';
import { placeOrder, previewOrder } from '@/server/checkout';
import { chooseForOrder } from '@/server/kitchen';
import { must, newUser, pick } from '../server/helpers';

const dish = pick((item) => item.id === 'D0001');
const anotherKitchen = pick((item, open, city) => open && city === 'Bengaluru' && item.restaurant_id !== dish.restaurant_id);
const HOUR = 3_600_000;

type Person = Awaited<ReturnType<typeof newUser>>;
async function orderOf(person: Person, quantity = 1, choice = dish, kitchen_requests?: string[]) {
  must(await addToCart(person.id, { dish_id: choice.id, quantity, replace_cart: false, kitchen_requests }));
  const preview = must(await previewOrder(person.id, {}));
  const order = must(await placeOrder(person.id, preview.confirmation_id));
  return { ...order, receipt: preview.receipt };
}

function clock(at: number) {
  if (!vi.isFakeTimers()) vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(at);
}
const afterDelivery = (placed: string) => clock(Date.parse(placed) + 241_000);
afterEach(() => vi.useRealTimers());

const noPrior = { portions: [], refunded: 0, refundsRecently: 0 };
let frozen: FrozenFacts;
beforeAll(async () => {
  const person = await newUser();
  const order = await orderOf(person, 2);
  frozen = {
    receipt: order.receipt, placed_at: order.placed_at, approved_at: order.placed_at,
    status_history: [
      { status: 'PLACED', reached_at: order.placed_at },
      { status: 'DELIVERED', reached_at: new Date(Date.parse(order.placed_at) + 240_000).toISOString() },
    ],
    kitchen_requests: [], choice: null,
  };
});

describe('published put-right rules', () => {
  it.each([['missing', 1], ['wrong_dish', 2]] as const)('uses the price of the ordered portion for %s', (kind, rule) => {
    const result = putRight(frozen, { kind, dish: dish.name }, noPrior);
    expect(result).toMatchObject({ rule, result: 'refund_simulated', amount: dish.price, portions: [{ line: 0, quantity: 1 }] });
    expect(result.says).toContain(SIMULATED_REFUND);
  });

  const request = (answer: 'can_do' | 'cannot'): KitchenRequest => ({
    id: 'rule-request', dish_id: dish.id, dish: dish.name, kind: 'leave_out', text: 'Leave out the masala',
    answer, answered_by: 'simulated_kitchen', answered_at: frozen.placed_at,
  });

  it('refunds when an accepted request was missed', () => {
    const result = putRight({ ...frozen, kitchen_requests: [request('can_do')] }, {
      kind: 'request_not_followed', request_id: 'rule-request',
    }, noPrior);
    expect(result).toMatchObject({ rule: 3, result: 'refund_simulated', amount: dish.price });
    expect(result.evidence.at(-1)?.says).toMatch(/Can do/);
  });

  it('shows the dated Cook it choice when the kitchen refused', () => {
    const choice = { chose: 'cook_as_it_is', at: frozen.status_history[1]!.reached_at } as const;
    const result = putRight({ ...frozen, kitchen_requests: [request('cannot')], choice }, {
      kind: 'request_not_followed', dish: dish.name, request_id: 'rule-request',
    }, noPrior);
    expect(result).toMatchObject({ rule: 4, result: 'shown_only', amount: 0 });
    expect(result.evidence.at(-1)).toMatchObject({ at: choice.at, says: expect.stringContaining('Cook it as it is') });
  });

  it('shows the safety line first and the whole bill for a diet or allergy report', () => {
    const decision = putRight(frozen, { kind: 'against_my_rules' }, noPrior);
    expect(decision).toMatchObject({ rule: 5, result: 'refund_simulated', amount: frozen.receipt.total });
    expect(decision.says.split('\n')[0]).toBe(FOOD_SAFETY);
    expect(decision.says).toContain(NO_SUPPORT_TEAM);
    const partial = putRight(frozen, { kind: 'against_my_rules' }, { ...noPrior, refunded: dish.price, portions: [{ line: 0, quantity: 1 }] });
    expect(partial.amount).toBe(dish.price);
  });

  it('shows both times for late reports and routes later delivery to a person', () => {
    const onTime = putRight(frozen, { kind: 'late' }, noPrior);
    expect(onTime).toMatchObject({ rule: 6, result: 'shown_only', amount: 0 });
    expect(onTime.evidence).toHaveLength(2);
    const afterPromise = new Date(Date.parse(frozen.placed_at) + (frozen.receipt.delivery.eta_minutes + 1) * 60_000).toISOString();
    const delayed = putRight({
      ...frozen, status_history: [{ status: 'PLACED', reached_at: frozen.placed_at }, { status: 'DELIVERED', reached_at: afterPromise }],
    }, { kind: 'late' }, noPrior);
    expect(delayed).toMatchObject({ rule: 6, result: 'with_a_person', amount: 0 });
    expect(delayed.evidence.at(-1)?.at).toBe(afterPromise);
  });

  it.each([{ kind: 'other', words: 'The food was cold.' }, { kind: 'missing', dish: 'A dish outside this bill' }] as const)(
    'gives a person a report when the bill cannot establish it', (input) => {
      const result = putRight(frozen, input, noPrior);
      expect(result).toMatchObject({ rule: 7, result: 'with_a_person', amount: 0 });
      expect(result.says).toContain(NO_SUPPORT_TEAM);
    },
  );
});

function request(token: string | undefined, method: string, input?: CaseInput) {
  return new Request('http://localhost', {
    method, headers: {
      ...(token && { authorization: `Bearer ${token}` }),
      ...(input && { 'content-type': 'application/json' }),
    }, body: input && JSON.stringify(input),
  });
}
const route = (id: string) => ({ params: Promise.resolve({ id }) });
const missing = { kind: 'missing', dish: dish.name, quantity: 1, words: 'One portion was missing' } as const;

async function send(token: string, id: string, input: CaseInput) {
  const response = await report(request(token, 'POST', input), route(id));
  const data = await response.json();
  return { status: response.status, ...data };
}

describe('case routes and the delivered order record', () => {
  it.each([['Less oil', 3, 'refund_simulated'], ['No masala', 4, 'shown_only']] as const)(
    'decides a case from the delivered kitchen answer for %s', async (text, rule, result) => {
      const person = await newUser();
      const order = await orderOf(person, 1, dish, [text]);
      const placed = Date.parse(order.placed_at);
      clock(placed + 80_000);
      const choice = rule === 4 ? must(await chooseForOrder(person.id, order.order_id, 'cook_as_it_is')).order.choice : null;
      clock(placed + 260_000);
      const decision = await send(person.token, order.order_id, { kind: 'request_not_followed', dish: dish.name });
      expect(decision).toMatchObject({ status: 200, case: { rule, result, amount: rule === 3 ? dish.price : 0 } });
      const id = decision.case.case_id;
      const handedOff = await disagree(request(person.token, 'POST'), route(id)).then((response) => response.json());
      expect(handedOff.file).toMatchObject({
        choice, kitchen_requests: [{ text, answer: rule === 3 ? 'can_do' : 'cannot', answered_by: 'simulated_kitchen' }],
      });
    },
  );

  it('counts a simultaneous double click once, reserves portions and keeps the refund sum within the bill', async () => {
    const person = await newUser();
    const order = await orderOf(person, 2);
    afterDelivery(order.placed_at);
    const [one, two] = await Promise.all([
      send(person.token, order.order_id, missing),
      send(person.token, order.order_id, missing),
    ]);
    expect(one).toEqual(two);
    expect(one).toMatchObject({ status: 200, case: { amount: dish.price } });
    const excess = await send(person.token, order.order_id, { ...missing, quantity: 2, words: 'Both portions were missing' });
    expect(excess.status).toBe(400);
    const safety = await send(person.token, order.order_id, { kind: 'against_my_rules', words: 'It broke my food rules.' });
    expect(safety).toMatchObject({
      status: 200, case: { rule: 5, amount: dish.price },
      file: { receipt: { total: 2 * dish.price }, notice: NO_SUPPORT_TEAM },
    });
    const stored = await list(request(person.token, 'GET'), route(order.order_id)).then((res) => res.json());
    expect(stored.cases).toHaveLength(2);
    expect(stored.cases.reduce((sum: number, item: { amount: number }) => sum + item.amount, 0)).toBe(2 * dish.price);
  });

  it('routes the third refund in 30 days to a person across concurrent orders', async () => {
    const person = await newUser();
    const orders = [await orderOf(person), await orderOf(person), await orderOf(person)];
    afterDelivery(orders[2]!.placed_at);
    const decisions = await Promise.all(orders.map(({ order_id }) => send(person.token, order_id, missing)));
    expect(decisions.map(({ status }) => status)).toEqual([200, 200, 200]);
    expect(decisions.map((decision) => decision.case.result).sort()).toEqual(['refund_simulated', 'refund_simulated', 'with_a_person']);
    const toAPerson = decisions.find(({ file }) => file);
    expect(toAPerson?.file).toMatchObject({ report: missing, approved_at: expect.any(String), status_history: expect.any(Array) });

    clock(Date.now() + 31 * 24 * HOUR);
    const later = await orderOf(person);
    afterDelivery(later.placed_at);
    expect(await send(person.token, later.order_id, missing)).toMatchObject({ status: 200, case: { result: 'refund_simulated' } });
  });

  it('only opens new cases after delivery and for the next 24 hours', async () => {
    const person = await newUser();
    const order = await orderOf(person);
    expect((await send(person.token, order.order_id, missing)).status).toBe(400);
    clock(Date.parse(order.placed_at) + (24 * HOUR) + 240_000);
    expect((await send(person.token, order.order_id, missing)).status).toBe(200);
    clock(Date.now() + 1);
    expect((await send(person.token, order.order_id, { kind: 'late' })).status).toBe(400);
  });

  it('handoff is one tap, keeps the submitted words, and is private to the owner', async () => {
    const [owner, foreign] = [await newUser(), await newUser()];
    const order = await orderOf(owner);
    afterDelivery(order.placed_at);
    expect((await send(foreign.token, order.order_id, missing)).status).toBe(404);
    expect((await list(request(foreign.token, 'GET'), route(order.order_id))).status).toBe(404);
    expect((await feedback(request(foreign.token, 'POST'), route(order.order_id))).status).toBe(404);
    const made = await send(owner.token, order.order_id, missing);
    const id = made.case.case_id;
    expect((await getCase(request(foreign.token, 'GET'), route(id))).status).toBe(404);
    expect((await disagree(request(foreign.token, 'POST'), route(id))).status).toBe(404);
    expect((await disagree(request(undefined, 'POST'), route(id))).status).toBe(401);
    const sent = await disagree(request(owner.token, 'POST'), route(id)).then((res) => res.json());
    expect(sent).toMatchObject({
      case: { result: 'with_a_person', disagreed_at: expect.any(String), words: missing.words },
      file: {
        receipt: { items: [{ dish_id: dish.id }], total: dish.price },
        approved_at: order.placed_at, kitchen_requests: [], report: missing,
        status_history: expect.arrayContaining([{ status: 'DELIVERED', reached_at: expect.any(String) }]), notice: NO_SUPPORT_TEAM,
      },
    });
    expect(await getCase(request(owner.token, 'GET'), route(id)).then((res) => res.json())).toEqual(sent);
  });

  it('shows a kitchen record after three answered deliveries and counts each order once', async () => {
    const owner = await newUser();
    const order = await orderOf(owner, 1, anotherKitchen);
    afterDelivery(order.placed_at);
    const url = route(anotherKitchen.restaurant_id);
    const read = async () => kitchenRecord(request(undefined, 'GET'), url).then((res) => res.json());
    const people = await Promise.all([newUser(), newUser()]);
    for (const person of people) {
      const extra = await orderOf(person, 1, anotherKitchen);
      afterDelivery(extra.placed_at);
      const ownerFeedback = () => feedback(request(person.token, 'POST'), route(extra.order_id));
      expect((await ownerFeedback()).status).toBe(200);
      expect((await ownerFeedback()).status).toBe(200);
    }
    expect(await read()).toEqual({ ok: true, record: null });
    expect((await send(owner.token, order.order_id, {
      kind: 'wrong_dish', dish: anotherKitchen.name, quantity: 1,
    })).status).toBe(200);
    expect(await read()).toEqual({
      ok: true, record: {
        restaurant_id: anotherKitchen.restaurant_id, answered_deliveries: 3,
        dishes: 3, dishes_right: 2, requests: 0, requests_kept: 0,
      },
    });
  });
});
