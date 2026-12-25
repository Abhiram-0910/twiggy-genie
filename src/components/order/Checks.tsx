import { useWords } from '@/components/lib/use-language';
import { foodName } from '@/components/lib/words';
import { CHECK_NAMES, longCheck, shortCheck } from '@/components/lib/rule-words';
import { Icon, Tick } from '@/components/parts/Icon';
import type { Words } from '@/components/words';
import type { Receipt } from '@/contract';
import { unlabelledFood } from '@/domain/receipt';

/** The five checks of the server. The total is hot when a second question will come. `checking`: the cart has changed, so the old results say nothing. */
export function Checks({ receipt, checking }: { receipt: Receipt; checking?: boolean }) {
  const t = useWords();
  return <ul className="checks">
    {receipt.checks.map((check) => {
      if (checking) return <li key={check.rule}><Tick on={false} /><span>{t('{check}: checking', { check: t(CHECK_NAMES[check.rule]) })}</span></li>;
      const hot = !check.passed || (check.rule === 'total' && receipt.second_question.needed);
      return (
        <li key={check.rule} className={hot ? 'hot' : ''} title={check.based_on}>
          <Tick hot={hot} /><span className="long">{longCheck(check, receipt, t)}</span><span className="short">{shortCheck(check, receipt, t)}</span>
        </li>
      );
    })}
  </ul>;
}

/** So many letters fit into the closed note on a phone. */
const ONE_LINE = 34;
/** "Mustard, sesame: not labelled", or as many foods as fit and the number of the others. */
function foodsLine(foods: string[], t: Words): string {
  const line = (shown: number) => {
    const named = foods.slice(0, shown).join(', ');
    return shown < foods.length ? t('{foods} and {more} more: not labelled', { foods: named, more: foods.length - shown }) : t('{foods}: not labelled', { foods: named });
  };
  let shown = foods.length;
  while (shown > 1 && line(shown).length > ONE_LINE) shown -= 1;
  return line(shown);
}

/** The notes of the server have no code. Two kinds are known by their fixed text, and the foods of a third by the names of the data. The rest stays English. */
function noteWords(note: string, t: Words): string {
  if (t.language === 'en') return note;
  const food = unlabelledFood(note);
  if (food) return t('{food}: not labelled. The data does not say which dishes contain it. Ask the restaurant before you order.', { food });
  const kitchen = note.match(/^([^:]+): this kitchen also cooks with (?:it|them)\. The data says nothing about traces\.$/)?.[1];
  if (kitchen) return t('{foods}: this kitchen also cooks with it. The data says nothing about traces.', { foods: kitchen.split(', ').map((name) => foodName(name, t)).join(', ') });
  return t.any(note);
}

/** What the data cannot tell. The foods stand in the closed line, so nobody can miss that something is unknown. */
export function NotKnown({ notes }: { notes: string[] }) {
  const t = useWords();
  const foods = notes.map(unlabelledFood).filter((food) => food !== undefined);
  const rest = foods.length ? notes : notes.slice(1);
  return notes.length > 0 && (
    <details className="note">
      <summary>
        <span>{foods.length ? foodsLine(foods, t) : noteWords(notes[0]!, t)}{foods.length > 0 && <span className="far">{t('. Ask the restaurant before you order.')}</span>}</span><Icon name="down" />
      </summary>
      {rest.length > 0 && <ul>{rest.map((note) => <li key={note}>{noteWords(note, t)}</li>)}</ul>}
    </details>
  );
}
