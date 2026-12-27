'use client';

import { useState } from 'react';
import { useTheDesk } from '@/components/frame/DeskProvider';
import { refusalWords } from '@/components/lib/refusal-words';
import { useWords } from '@/components/lib/use-language';
import { isRunning } from '@/components/lib/words';
import { Button } from '@/components/parts/Button';
import type { Choice, KitchenRequest, PromisedOrder } from '@/contract';
import { chooseOrderOption, openKitchenLink } from '@/components/orders/promise-api';

function answerLabel(req: KitchenRequest, t: ReturnType<typeof useWords>) {
  if (req.answer === 'waiting') return t('Waiting for kitchen');
  const who = req.answered_by === 'kitchen_screen' ? t('kitchen screen') : t('simulated kitchen');
  return req.answer === 'can_do'
    ? t('Can do ({who})', { who })
    : t('Can’t do ({who})', { who });
}

export function OrderChoiceButtons({
  order,
  onOrderUpdated,
}: {
  order: PromisedOrder;
  onOrderUpdated?: (next: PromisedOrder) => void;
}) {
  const { orders } = useTheDesk();
  const t = useWords();
  const [choiceBusy, setChoiceBusy] = useState<Choice | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  if (order.waiting_for !== 'you') return null;

  async function pickChoice(choice: Choice) {
    if (choiceBusy) return;
    setChoiceBusy(choice);
    setProblem(null);
    const res = await chooseOrderOption(order.order_id, choice);
    setChoiceBusy(null);
    if (!res.ok) {
      setProblem(refusalWords(res.refusal, t));
      return;
    }
    orders.hearOrder(res.order);
    onOrderUpdated?.(res.order);
  }

  return (
    <div className="promise-pause">
      <p className="second" role="alert">{t('The kitchen cannot do one of your requests. The clock is paused.')}</p>
      <div className="two equal">
        <Button
          busy={choiceBusy === 'cook_as_it_is'}
          disabled={choiceBusy !== null}
          onClick={() => void pickChoice('cook_as_it_is')}
        >
          {t('Cook it as it is')}
        </Button>
        <Button
          busy={choiceBusy === 'cancel'}
          disabled={choiceBusy !== null}
          onClick={() => void pickChoice('cancel')}
        >
          {t('Cancel')}
        </Button>
      </div>
      {problem && <p className="f-problem" role="alert">{problem}</p>}
    </div>
  );
}

export function OrderPromises({
  order,
  showInlineChoice = true,
  onOrderUpdated,
}: {
  order: PromisedOrder;
  showInlineChoice?: boolean;
  onOrderUpdated?: (next: PromisedOrder) => void;
}) {
  const t = useWords();
  const [kitchenBusy, setKitchenBusy] = useState(false);
  const [kitchenUrl, setKitchenUrl] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const requests = order.kitchen_requests ?? [];
  const running = isRunning(order);
  const waitingForYou = order.waiting_for === 'you';

  if (requests.length === 0 && !waitingForYou) return null;

  const latestAnswered = [...requests]
    .filter((r) => r.answer !== 'waiting')
    .sort((a, b) => (b.answered_at ?? '').localeCompare(a.answered_at ?? ''))[0];
  const announcement = latestAnswered
    ? `${latestAnswered.text}: ${answerLabel(latestAnswered, t)}`
    : '';

  async function openKitchenWindow() {
    if (kitchenBusy) return;
    setKitchenBusy(true);
    setProblem(null);
    const res = await openKitchenLink(order.order_id);
    setKitchenBusy(false);
    if (!res.ok) {
      setProblem(refusalWords(res.refusal, t));
      return;
    }
    setKitchenUrl(res.url);
    window.open(res.url, '_blank', 'noopener');
  }

  return (
    <div className="promise-box">
      {announcement && (
        <p className="vh" role="status" aria-live="polite" aria-atomic="true">
          {announcement}
        </p>
      )}
      {requests.length > 0 && (
        <ul className="promise-list" aria-label={t('Kitchen requests')}>
          {requests.map((req) => (
            <li key={req.id} className={`promise-row ${req.answer === 'cannot' ? 'hot' : req.answer === 'can_do' ? 'ok' : ''}`}>
              <div>
                <b>{req.text}</b>
                <span className="soft">{req.dish}</span>
              </div>
              <span className="promise-answer">
                {answerLabel(req, t)}
              </span>
            </li>
          ))}
        </ul>
      )}

      {showInlineChoice && waitingForYou && (
        <OrderChoiceButtons order={order} onOrderUpdated={onOrderUpdated} />
      )}

      {running && !waitingForYou && requests.length > 0 && (
        <div className="promise-kitchen-open">
          <Button busy={kitchenBusy} onClick={() => void openKitchenWindow()}>
            {t('Play the kitchen in a second window')}
          </Button>
          {kitchenUrl && (
            <p className="soft">
              <a href={kitchenUrl} target="_blank" rel="noreferrer" className="quiet-link">
                {t('Open kitchen screen')}
              </a>
            </p>
          )}
        </div>
      )}

      {problem && <p className="f-problem" role="alert">{problem}</p>}
    </div>
  );
}
