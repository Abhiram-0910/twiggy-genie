import type { ChatQuestion, PromisedOrder } from '@/contract';
import { listOrders } from '@/server/orders';
import { disagreeWithOrderCase, openOrderCase } from '@/server/order-cases';
import { caseWords, confirmWords, timeOf } from './case-words';
import { isClearNo, isClearYes } from './clear-yes';
import { chosenOption, complete, disagrees, feelsIll, type NextStep, placeReport, readComplaint, type Report, reportable, type Rules } from './complaint';
import type { Language } from './language';
import { plain } from './plain';
import { tagAll } from './requests';
import { refusalIn } from './sentences';
import { speaksOfCancelling } from './which-order';

type Asked = { userId: string; message: string; /** In both forms, when it was spoken. */ texts: string[]; report?: Report; case_id?: string; language: Language; rules: Rules; now?: Date };
export type CaseTalk = { text: string; question: ChatQuestion | null; report?: Report; case_id?: string };

/**
 * What the message says about food that has come, or the answer to a question about it. Null when it is about something else, and then a
 * report that waited is over. Nothing is filed without a clear yes, and what is decided comes from src/domain/put-right.ts, word for word.
 */
export async function talkOfCase({ userId, message, texts, report, case_id, language, rules, now = new Date() }: Asked): Promise<CaseTalk | null> {
  const words = caseWords(language);
  const says = (text: string, more: Partial<CaseTalk> = {}): CaseTalk => ({ text, question: null, ...more });
  const said = (made: Awaited<ReturnType<typeof openOrderCase>> | Awaited<ReturnType<typeof disagreeWithOrderCase>>) => (
    made.ok ? says([made.case.says, made.case.result !== 'with_a_person' && words.disagree].filter(Boolean).join('\n'), { case_id: made.case.case_id }) : says(refusalIn(language, made.refusal))
  );
  if (case_id && texts.every(disagrees)) return said(await disagreeWithOrderCase(userId, case_id));

  const ill = texts.some(feelsIll);
  const found = texts.map(readComplaint).find((one) => one !== null) ?? (ill ? { kind: 'other' as const } : null);
  const isTap = report?.options?.some(({ label }) => plain(label) === plain(message)) ?? false;
  if (!report && (!found || (!ill && texts.some(speaksOfCancelling)))) return null;
  const listed = await listOrders(userId);
  const orders = listed.ok ? reportable(listed.orders, now) : [];
  const first = (text: string) => [ill && words.ill, text].filter(Boolean).join(' ');

  const confirm = (ready: Report): CaseTalk => {
    const order = orders.find(({ order_id }) => order_id === ready.order_id)!;
    return says('', { question: { kind: 'clarify', question: first(confirmWords(ready, order, language, now)), options: [...words.yes_no] }, report: ready });
  };
  const next = (step: NextStep, kind: Report): CaseTalk => {
    if ('ready' in step) return confirm(step.ready);
    // The same dish in two orders, or twice the same kitchen: the time tells them apart.
    const label = ({ order, dish }: { order: PromisedOrder; dish: string }, text?: string) => (step.ask === 'order' ? `${order.restaurant.name}, ${timeOf(order, now)}` : [text ? `${text}, ${dish}` : dish, orders.length > 1 && timeOf(order, now)].filter(Boolean).join(', '));
    const options = step.options.map((one) => ({ label: label(one, 'text' in one ? one.text : undefined), order_id: one.order.order_id, ...(one.dish && { dish: one.dish }), ...('request_id' in one && { request_id: one.request_id }) }));
    return says('', { question: { kind: 'clarify', question: first(words.ask[step.ask]), options: options.map((one) => one.label) }, report: { ...kind, options } });
  };

  if (report?.options) {
    const option = chosenOption(message, report.options);
    const order = option && orders.find(({ order_id }) => order_id === option.order_id);
    if (option && order && (isTap || !texts.some(readComplaint))) {
      const chosen = { ...report, options: undefined, order_id: order.order_id, ...(option.request_id && { request_id: option.request_id }) };
      return confirm(option.dish ? complete(chosen, { order, dish: option.dish }, `${report.words} ${message}`) : chosen);
    }
  } else if (report) {
    if (plain(message) === plain(words.yes_no[0]) || texts.every(isClearYes)) {
      const { kind, order_id, dish, quantity, request_id, words: told } = report;
      return said(await openOrderCase(userId, order_id!, { kind, words: told, ...(dish && { dish }), ...(quantity && { quantity }), ...(request_id && { request_id }) }));
    }
    if (plain(message) === plain(words.yes_no[1]) || texts.every(isClearNo)) return says(words.not_filed);
  }
  if (!found) return null;
  // Nothing has come, and a food is named: that can be an allergy, and only the way of the food rules may read it.
  if (!orders.length) return ill && !texts.some((text) => tagAll(text).includes('@')) ? says(words.ill) : null;
  const step = placeReport(found, message, orders, rules, ill);
  return next(step, 'ready' in step ? step.ready : { kind: found.kind === 'inside' ? 'other' : found.kind === 'ignored' ? 'request_not_followed' : found.kind, words: message.slice(0, 500), ...(ill && { ill }) });
}
