import { useEffect, useState } from 'react';
import { useTheDesk } from '@/components/frame/DeskProvider';
import { useWords } from '@/components/lib/use-language';
import { stepWords } from '@/components/lib/step-words';
import { ruleWords } from '@/components/lib/rule-words';
import { useCount } from '@/components/lib/use-count';
import { Genie } from '@/components/parts/Genie';
import { Tick } from '@/components/parts/Icon';
import { Roll } from '@/components/parts/Roll';
import type { SearchResult } from '@/contract';

function Sieve({ result, hurry }: { result: SearchResult; hurry: boolean }) {
  const t = useWords();
  const { counts, city } = result;
  const { step, done } = useCount(counts, hurry);
  const now = counts[step]!;
  return (
    <div className="work-row">
      <div className="count">
        <Roll big>{String(now.dishes_left)}</Roll>
        <p>{step === 0 ? t('dishes in {city}', { city }) : done ? t('fit all your rules') : t('left after: {rule}', { rule: ruleWords(now, t).label })}</p>
      </div>
      <div className="sieve">
        <ul>
          {counts.map((count, i) => (
            <li key={count.rule} className={i <= step ? 'on' : ''}><Tick on={i <= step} /><span>{ruleWords(count, t).label}</span><b>{i <= step ? count.dishes_left.toLocaleString('en-IN') : ''}</b></li>
          ))}
        </ul>
        <div className="run"><i /></div>
      </div>
    </div>
  );
}

/** Genie at work. The big number is the real count of the search, rule by rule. */
export function Work() {
  const { turns, chips, shownFor } = useTheDesk();
  const t = useWords();
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 3000);
    return () => clearTimeout(timer);
  }, []);
  const turn = turns.at(-1);
  const search = turn?.answer?.searches.at(-1);
  const step = turn?.answer?.steps.at(-1);
  return (
    <section className="view v-work" aria-busy="true">
      <p className="me">{turn && (shownFor[turn.asked] ?? turn.asked)}</p>
      {search ? <Sieve key={search.id} result={search.result} hurry={turn?.answer?.settled ?? false} /> : (
        <div className="work-row">
          <div className="count">{chips.facts ? <><Roll big>{String(chips.facts.dishes)}</Roll><p>{t('dishes in your city')}</p></> : <Genie reads={.5} />}</div>
          <div className="sieve"><ul><li className="on"><Tick on={false} /><span role="status">{step ? stepWords(step, t) : t(slow ? 'Still working on this, one moment.' : 'Reading your sentence')}</span></li></ul><div className="run"><i /></div></div>
        </div>
      )}
    </section>
  );
}
