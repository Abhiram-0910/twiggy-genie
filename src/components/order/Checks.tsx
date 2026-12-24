import { CHECK_NAMES, longCheck, shortCheck } from '@/components/lib/rule-words';
import { Icon, Tick } from '@/components/parts/Icon';
import type { Receipt } from '@/contract';
import { unlabelledFood } from '@/domain/receipt';

/** The five checks of the server. The total is hot when a second question will come. `checking`: the cart has changed, so the old results say nothing. */
export const Checks = ({ receipt, checking }: { receipt: Receipt; checking?: boolean }) => (
  <ul className="checks">
    {receipt.checks.map((check) => {
      if (checking) return <li key={check.rule}><Tick on={false} /><span>{CHECK_NAMES[check.rule]}: checking</span></li>;
      const hot = !check.passed || (check.rule === 'total' && receipt.second_question.needed);
      return (
        <li key={check.rule} className={hot ? 'hot' : ''} title={check.based_on}>
          <Tick hot={hot} /><span className="long">{longCheck(check, receipt)}</span><span className="short">{shortCheck(check, receipt)}</span>
        </li>
      );
    })}
  </ul>
);

/** So many letters fit into the closed note on a phone. */
const ONE_LINE = 34;
/** "Mustard, sesame: not labelled", or as many foods as fit and the number of the others. */
function foodsLine(foods: string[]): string {
  const line = (shown: number) => `${foods.slice(0, shown).join(', ')}${shown < foods.length ? ` and ${foods.length - shown} more` : ''}: not labelled`;
  let shown = foods.length;
  while (shown > 1 && line(shown).length > ONE_LINE) shown -= 1;
  return line(shown);
}

/** What the data cannot tell. The foods stand in the closed line, so nobody can miss that something is unknown. */
export function NotKnown({ notes }: { notes: string[] }) {
  const foods = notes.map(unlabelledFood).filter((food) => food !== undefined);
  const rest = foods.length ? notes : notes.slice(1);
  return notes.length > 0 && (
    <details className="note">
      <summary>
        <span>{foods.length ? foodsLine(foods) : notes[0]}{foods.length > 0 && <span className="far">. Ask the restaurant before you order.</span>}</span><Icon name="down" />
      </summary>
      {rest.length > 0 && <ul>{rest.map((note) => <li key={note}>{note}</li>)}</ul>}
    </details>
  );
}
