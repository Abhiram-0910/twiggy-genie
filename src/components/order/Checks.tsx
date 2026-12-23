import { longCheck, shortCheck } from '@/components/lib/rule-words';
import { Icon, Tick } from '@/components/parts/Icon';
import type { Receipt } from '@/contract';

/** The five checks of the server. The total is hot when a second question will come. */
export const Checks = ({ receipt }: { receipt: Receipt }) => (
  <ul className="checks">
    {receipt.checks.map((check) => {
      const hot = !check.passed || (check.rule === 'total' && receipt.second_question.needed);
      return (
        <li key={check.rule} className={hot ? 'hot' : ''} title={check.based_on}>
          <Tick hot={hot} /><span className="long">{longCheck(check, receipt)}</span><span className="short">{shortCheck(check, receipt)}</span>
        </li>
      );
    })}
  </ul>
);

/** What the data cannot tell. One line when it is short, so nobody can miss that something is unknown. */
export const NotKnown = ({ notes }: { notes: string[] }) => notes.length > 0 && (
  <details className="note">
    <summary><span>{notes[0]}</span><Icon name="down" /></summary>
    {notes.length > 1 && <ul>{notes.slice(1).map((note) => <li key={note}>{note}</li>)}</ul>}
  </details>
);
