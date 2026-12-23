'use client';

import { useEffect } from 'react';
import { ChatErrorNotice, Question } from './ChatNotices';
import { ChatResults } from './ChatResults';
import { Counter } from './Counter';
import type { Answer, Turn } from './lib/read-turns';
import type { OrderDesk } from './lib/use-order-desk';
import { type ReadAloud, TurnFolds } from './TurnFolds';

type TurnsProps = {
  turns: Turn[];
  busy: boolean;
  desk: OrderDesk;
  /** The dishes on the bill or in the cart right now. */
  onBill: Set<string>;
  readAloud: ReadAloud;
  onAddDish: (dishId: string) => void;
  onAnswer: (text: string) => void;
  onRetry: () => void;
  onManual: () => void;
};

export function Turns(props: TurnsProps) {
  const { turns, busy } = props;
  const newest = turns.at(-1);
  const newestId = newest?.id;

  // Again when the answer ends: at the moment of sending the page can still be too short to scroll that far.
  useEffect(() => {
    if (turns.length > 1) document.getElementById(`msg-${newestId}`)?.scrollIntoView({ block: 'start' });
  }, [newestId, turns.length, busy]);

  return (
    <>
      {turns.slice(0, -1).map((turn) => <OldTurn key={turn.id} turn={turn} {...props} />)}
      {newest && (
        <article className="turn">
          <p id={`msg-${newest.id}`} className="me">{newest.asked}</p>
          <NewAnswer {...props} answer={newest.answer} />
        </article>
      )}
    </>
  );
}

/** An earlier turn: what was said, and the rest one tap away. */
function OldTurn({ turn, ...props }: TurnsProps & { turn: Turn }) {
  const { answer, asked } = turn;
  const said = answer && [answer.text, ...answer.questions.map(({ question }) => question), ...answer.errors.map(({ message }) => message)]
    .filter(Boolean).join('\n');
  return (
    <article className="turn old">
      <p className="old-me">{asked}</p>
      {said && <p className="old-say">{said}</p>}
      {answer && (
        <details className="fold">
          <summary>What this answer rests on</summary>
          <TurnFolds {...props} answer={answer} latest={false} />
        </details>
      )}
    </article>
  );
}

function NewAnswer({ answer, busy, desk, onBill, onAddDish, onAnswer, onRetry, onManual }: TurnsProps & { answer: Answer | null }) {
  const running = busy ? answer?.steps.findLast(({ state }) => state === 'running')?.says : undefined;
  const search = answer?.searches.findLast(({ result }) => result.counts.length > 0);
  const text = answer?.text || null;
  const waiting = busy && !answer?.settled ? (running ?? 'Checking the menu…') : null;
  return (
    <>
      {search ? (
        <Counter
          key={search.id} search={search.result} hurry={!busy || Boolean(answer?.settled)} sentence={text} working={running}
          asking={answer!.questions.length > 0}
          onBill={onBill} addingDishId={desk.addingDishId} onAddDish={onAddDish}
        />
      ) : (text ?? waiting) && (
        <p className="say" role={text ? undefined : 'status'} aria-live="polite" data-testid={text ? 'genie-sentence' : undefined}>{text ?? waiting}</p>
      )}
      {answer?.questions.map((question) => <Question key={question.question} question={question} disabled={busy} onAnswer={onAnswer} />)}
      {answer?.errors.map((error) => <ChatErrorNotice key={error.code} error={error} busy={busy} onRetry={onRetry} onManual={onManual} />)}
      {search && search.result.restaurants.length === 0 && !busy && (
        <div className="mt-4">
          <ChatResults
            result={search.result} hideCounts activeMenu={null} menuLoadingId={null} addingDishId={desk.addingDishId}
            onAddDish={onAddDish} onOpenMenu={(id) => void desk.openMenu(id)} onCloseMenu={() => desk.setActiveMenu(null)}
          />
        </div>
      )}
    </>
  );
}
