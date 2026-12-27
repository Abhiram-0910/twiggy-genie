'use client';

import { useCallback, useEffect, useState } from 'react';
import { refusalWords } from '@/components/lib/refusal-words';
import { useWords } from '@/components/lib/use-language';
import { clockTime, rupees } from '@/components/lib/words';
import { Button } from '@/components/parts/Button';
import type { Sentence } from '@/components/words';
import type { Case, CaseKind, PromisedOrder } from '@/contract';
import { createOrderCase, disagreeCase, fetchOrderCases } from './promise-api';

const KIND_LABELS = {
  missing: 'Missing dish',
  wrong_dish: 'Wrong dish',
  request_not_followed: 'Request not followed',
  against_my_rules: 'Against my food rules',
  late: 'Arrived late',
  other: 'Something else',
} as const satisfies Record<CaseKind, Sentence>;

const RESULT_LABELS = {
  refund_simulated: 'Simulated refund',
  shown_only: 'Recorded only (no refund)',
  with_a_person: 'Sent to a person',
} as const;

export function OrderCases({ order }: { order: PromisedOrder }) {
  const t = useWords();
  const [cases, setCases] = useState<Case[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [answeredOk, setAnsweredOk] = useState(false);
  const [open, setOpen] = useState(false);
  const [selectedDish, setSelectedDish] = useState<string>(order.items[0]?.name ?? '');
  const [selectedKind, setSelectedKind] = useState<CaseKind | null>(null);
  const [selectedReqId, setSelectedReqId] = useState<string>('');
  const [words, setWords] = useState('');
  const [busy, setBusy] = useState(false);
  const [disagreeBusy, setDisagreeBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const loadCases = useCallback(async () => {
    const res = await fetchOrderCases(order.order_id);
    if (res.ok) {
      setCases(res.cases);
    }
    setLoaded(true);
  }, [order.order_id]);

  useEffect(() => {
    const timer = setTimeout(() => void loadCases(), 0);
    return () => clearTimeout(timer);
  }, [loadCases]);

  if (order.status !== 'DELIVERED') return null;

  const dishRequests = (order.kitchen_requests ?? []).filter((r) => !selectedDish || r.dish === selectedDish);

  async function submitCase() {
    if (!selectedKind || busy) return;
    setBusy(true);
    setProblem(null);
    const matchedItem = order.items.find((i) => i.name === selectedDish);
    const res = await createOrderCase(order.order_id, {
      kind: selectedKind,
      ...(selectedKind !== 'late' && selectedDish ? { dish: selectedDish, quantity: matchedItem?.quantity } : {}),
      ...(selectedKind === 'request_not_followed' && selectedReqId ? { request_id: selectedReqId } : {}),
      ...(words.trim() ? { words: words.trim() } : {}),
    });
    setBusy(false);
    if (!res.ok) {
      setProblem(refusalWords(res.refusal, t));
      return;
    }
    setCases((prev) => [res.case, ...prev]);
    setOpen(false);
    setSelectedKind(null);
    setWords('');
    setSelectedReqId('');
  }

  async function onDisagree(caseId: string) {
    if (disagreeBusy) return;
    setDisagreeBusy(caseId);
    setProblem(null);
    const res = await disagreeCase(caseId);
    setDisagreeBusy(null);
    if (!res.ok) {
      setProblem(refusalWords(res.refusal, t));
      return;
    }
    setCases((prev) => prev.map((c) => (c.case_id === caseId ? res.case : c)));
  }

  return (
    <section className="case-box" aria-label={t('Delivery check')}>
      {!open && cases.length === 0 && !answeredOk && loaded && (
        <div className="case-prompt">
          <p className="q">{t('Did everything come as you asked?')}</p>
          <div className="two equal">
            <Button onClick={() => setAnsweredOk(true)}>{t('Yes')}</Button>
            <Button className="firm" onClick={() => setOpen(true)}>{t('Something is wrong')}</Button>
          </div>
        </div>
      )}

      {answeredOk && cases.length === 0 && !open && (
        <p className="soft" role="status">{t('Marked: everything came as you asked.')}</p>
      )}

      {open && (
        <div className="case-form stack">
          <div className="case-form-head">
            <p className="q">{t('Tell us what happened')}</p>
            <Button className="bare" onClick={() => setOpen(false)}>{t('Close')}</Button>
          </div>

          {selectedKind !== 'late' && order.items.length > 0 && (
            <div className="stack">
              <p className="soft">{t('1. Tap the dish')}</p>
              <div className="chips wrap" role="group" aria-label={t('1. Tap the dish')}>
                {order.items.map((item) => (
                  <button
                    key={item.dish_id + item.name}
                    type="button"
                    className="chip"
                    aria-pressed={selectedDish === item.name}
                    onClick={() => setSelectedDish(item.name)}
                  >
                    {item.quantity} × {item.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="stack">
            <p className="soft">{t('2. Tap what happened')}</p>
            <div className="chips wrap" role="group" aria-label={t('2. Tap what happened')}>
              {(Object.keys(KIND_LABELS) as CaseKind[]).map((kind) => (
                <button
                  key={kind}
                  type="button"
                  className="chip"
                  aria-pressed={selectedKind === kind}
                  onClick={() => setSelectedKind(kind)}
                >
                  {t(KIND_LABELS[kind])}
                </button>
              ))}
            </div>
          </div>

          {selectedKind === 'request_not_followed' && dishRequests.length > 0 && (
            <div className="stack">
              <p className="soft">{t('Which kitchen request?')}</p>
              <div className="chips wrap">
                {dishRequests.map((req) => (
                  <button
                    key={req.id}
                    type="button"
                    className="chip"
                    aria-pressed={selectedReqId === req.id}
                    onClick={() => setSelectedReqId(req.id)}
                  >
                    {req.text}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="case-note-field">
            <label htmlFor={`case-words-${order.order_id}`} className="soft">{t('Details (optional)')}</label>
            <textarea
              id={`case-words-${order.order_id}`}
              rows={2}
              maxLength={500}
              value={words}
              placeholder={t('What arrived or what went wrong')}
              onChange={(e) => setWords(e.target.value)}
            />
          </div>

          {problem && <p className="f-problem" role="alert">{problem}</p>}

          <div className="actions">
            <Button className="firm" busy={busy} disabled={!selectedKind} onClick={() => void submitCase()}>
              {t('Check the rule')}
            </Button>
          </div>
        </div>
      )}

      {cases.length > 0 && (
        <div className="case-list stack">
          {!open && (
            <div className="actions">
              <Button onClick={() => setOpen(true)}>{t('Report another issue')}</Button>
            </div>
          )}
          {cases.map((c) => (
            <article key={c.case_id} className="case-file" aria-label={t('Case file {id}', { id: c.case_id })}>
              <div className="case-file-head">
                <b>{t('Rule {rule}', { rule: c.rule })}: {t(RESULT_LABELS[c.result])}</b>
                {c.amount > 0 && <strong className="case-amount">{rupees(c.amount)}</strong>}
              </div>
              <p role="status">{c.says}</p>
              {c.dish && <p className="soft">{c.quantity ? `${c.quantity} × ` : ''}{c.dish} · {t(KIND_LABELS[c.kind])}</p>}
              {c.evidence.length > 0 && (
                <ul className="case-evidence">
                  {c.evidence.map((ev, idx) => (
                    <li key={idx}>
                      <span>{ev.says}</span>
                      {ev.at && <time className="soft">{clockTime(ev.at, t)}</time>}
                    </li>
                  ))}
                </ul>
              )}
              <p className="soft">{t('This demo has no support team.')}</p>
              {c.disagreed_at ? (
                <p className="soft" role="status">{t('Marked for a person at {time}. This demo has no support team.', { time: clockTime(c.disagreed_at, t) })}</p>
              ) : (
                <Button busy={disagreeBusy === c.case_id} onClick={() => void onDisagree(c.case_id)}>
                  {t('I disagree')}
                </Button>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
