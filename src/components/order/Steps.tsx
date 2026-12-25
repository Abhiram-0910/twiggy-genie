import { useWords } from '@/components/lib/use-language';
import { refusalWords } from '@/components/lib/refusal-words';
import { stepWords } from '@/components/lib/step-words';
import { rupees, statusWords } from '@/components/lib/words';
import { Tick } from '@/components/parts/Icon';
import type { ChatStep, ChatUsage } from '@/contract';

/** What went into the tool, by the names of the tool. An id of a confirmation never comes to the page, and would not stand here either. */
const inputOf = (args: ChatStep['args']) => Object.entries(args)
  .filter(([name, value]) => !/confirmation|token/.test(name) && value !== undefined && value !== null && !(Array.isArray(value) && !value.length))
  .map(([name, value]) => `${name} ${Array.isArray(value) ? value.join(', ') : String(value)}`).join(' · ');

/** What Genie did: each tool with its purpose, what went in, what came out, when, and how long it took. */
export function Steps({ steps, usage }: { steps: ChatStep[]; usage?: ChatUsage }) {
  const t = useWords();
  const outcome = ({ state, result, refusal_code, problem }: ChatStep) => {
    if (state === 'running') return t('Running');
    if (state === 'refused') return refusal_code ? t('Refused: {reason}', { reason: refusalWords({ code: refusal_code, message: problem ?? '' }, t) || refusal_code }) : t('Did not work');
    const { dishes, in_cart, total, status } = result ?? {};
    return [
      dishes !== undefined && t.count(dishes, '{count} dish fits', '{count} dishes fit'), in_cart !== undefined && t.count(in_cart, '{count} dish in the cart', '{count} dishes in the cart'),
      status && statusWords(status, t).word, total !== undefined && rupees(total),
    ].filter(Boolean).join(', ') || t('Done');
  };
  return (
    <ol className="steps">
      {steps.map((step, i) => {
        const input = inputOf(step.args);
        const when = step.at && new Date(step.at).toLocaleTimeString(`${t.language}-IN`, { hour: 'numeric', minute: '2-digit', second: '2-digit' });
        return (
          <li key={i} data-state={step.state}>
            <Tick on={step.state !== 'running'} hot={step.state === 'refused'} />
            <div>
              <span>{stepWords(step, t)}</span>
              <small><code>{step.tool}</code>{input && <> · {input}</>}</small>
              <small>{outcome(step)}{when && <> · {t('at {time}', { time: when })}</>}{step.ms !== undefined && <> · {t('{seconds} seconds', { seconds: (step.ms / 1000).toFixed(1) })}</>}</small>
            </div>
          </li>
        );
      })}
      {usage && <li><small>{usage.rupees === null ? t('{seconds} seconds', { seconds: (usage.ms / 1000).toFixed(1) }) : t('{seconds} seconds, {price} for the thinking', { seconds: (usage.ms / 1000).toFixed(1), price: `₹${usage.rupees.toFixed(2)}` })}</small></li>}
    </ol>
  );
}
