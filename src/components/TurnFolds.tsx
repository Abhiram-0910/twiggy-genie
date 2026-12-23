import { ChatResults } from './ChatResults';
import type { Answer } from './lib/read-turns';
import type { OrderDesk } from './lib/use-order-desk';
import { RuleStrip } from './RuleStrip';

export type ReadAloud = { speakingId: string | null; toggle: (id: string, text: string) => void } | null;

type TurnFoldsProps = {
  answer: Answer;
  desk: OrderDesk;
  onBill: Set<string>;
  onAddDish: (dishId: string) => void;
  readAloud: ReadAloud;
  /** The newest turn shows the counts of its last search on the counter already. */
  latest: boolean;
};

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** What stands behind an answer. Closed until somebody wants to know. */
export function TurnFolds({ answer, desk, onBill, onAddDish, readAloud, latest }: TurnFoldsProps) {
  const { id, text, steps, searches, usage } = answer;
  const counted = searches.filter(({ result }) => result.counts.length > 0);
  return (
    <div className="turn-extras">
      {searches.map(({ id: searchId, result }) => {
        const onIt = result.restaurants.flatMap(({ dishes }) => dishes).filter(({ dish_id }) => onBill.has(dish_id)).length;
        const rest = result.fitting_dishes - onIt;
        if (rest <= 0) return null;
        return (
          <details key={searchId} className="fold">
            <summary>{onIt ? `${count(rest, 'other dish', 'other dishes')} that fit` : count(rest, 'dish fits', 'dishes fit')}, with their menus</summary>
            <div>
              <ChatResults
                result={result} hideCounts excludeDishIds={[...onBill]} activeMenu={desk.activeMenu} menuLoadingId={desk.menuLoadingId}
                addingDishId={desk.addingDishId} onAddDish={onAddDish} onOpenMenu={(rid) => void desk.openMenu(rid)} onCloseMenu={() => desk.setActiveMenu(null)}
              />
            </div>
          </details>
        );
      })}
      {(latest ? counted.slice(0, -1) : counted).map(({ id: searchId, result }) => (
        <details key={searchId} className="fold">
          <summary>{result.counts[0]!.dishes_left} dishes checked, {result.fitting_dishes} fit</summary>
          <div><div className="counter"><RuleStrip counts={result.counts} /></div></div>
        </details>
      ))}
      {steps.length > 0 && (
        <details className="fold">
          <summary>{count(steps.length, 'tool step', 'tool steps')}: {steps.map(({ says }) => says).join(', ')}</summary>
          <div>
            <ol className="trace">
              {steps.map((step, i) => (
                <li key={i}>
                  <span className="min-w-0">
                    {step.says}
                    {step.added.length > 0 && <span className="block">Added from your words: {step.added.join(', ')}</span>}
                  </span>
                  <b className={step.state === 'refused' ? 'text-[var(--color-error)]' : ''}>
                    {step.state === 'done' ? 'Done' : step.state === 'running' ? 'Running' : (step.refusal_code ?? 'Refused')}
                  </b>
                </li>
              ))}
            </ol>
            {usage && (
              <p className="mt-2 text-sm">
                {[
                  usage.model, `${usage.ms} ms`, `${usage.input_tokens + usage.output_tokens} tokens`,
                  usage.rupees !== null && `₹${usage.rupees.toFixed(2)}`,
                ].filter(Boolean).join(', ')}
              </p>
            )}
          </div>
        </details>
      )}
      {usage?.model?.startsWith('gemini-') && <p className="text-[15px]">Answered by the spare model, because the main one was not available.</p>}
      {text && readAloud && (
        <button type="button" onClick={() => readAloud.toggle(id, text)} className="link-btn text-[15px]">
          {readAloud.speakingId === id ? 'Stop reading' : 'Read aloud'}
        </button>
      )}
    </div>
  );
}
