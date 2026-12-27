import { inOurWords, judgeWish, simulatedAnswer } from '@/agent/requests';
import { type AskedRequest, type Profile, type Receipt, refuse } from '@/contract';
import type { StoredKitchen } from '@/domain/kitchen';

/**
 * The wishes for one dish, checked against the rules of the person who eats it. Not sent: the old ones stay. `friend`: his wishes are
 * stored in the words of code, because a model of the host reads them.
 */
export function askKitchen(texts: string[] | undefined, eater: Pick<Profile, 'diet' | 'allergens' | 'unlabelled_allergies'>, dish_id: string, before?: AskedRequest[] | null, friend = false) {
  if (!texts) return { ok: true as const, requests: before ?? null };
  const requests: AskedRequest[] = [];
  for (const said of texts) {
    const judged = judgeWish(said, eater);
    if (!judged.ok) return refuse(judged.code, judged.why, { dish_ids: [dish_id] });
    const own = friend ? inOurWords(said) : judged.wish;
    if (!own) return refuse('INVALID_INPUT', 'In a group order a request must be one of the usual ones, such as No onion, Less oil, Extra spicy or Gravy separate.');
    if (requests.some(({ text }) => text === own.text)) continue;
    requests.push({ id: before?.find(({ text }) => text === own.text)?.id ?? crypto.randomUUID().slice(0, 13), kind: own.kind, text: own.text });
  }
  return { ok: true as const, requests: requests.length ? requests : null };
}

/** What the order keeps of the wishes on its bill. */
export function kitchenOf(items: Receipt['items']): StoredKitchen | null {
  const requests = items.flatMap(({ dish_id, name, kitchen_requests }) => (kitchen_requests ?? []).map((request) => ({ ...request, dish_id, dish: name, simulated: simulatedAnswer(request.text, name) })));
  return requests.length ? { requests } : null;
}
