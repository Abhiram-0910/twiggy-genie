import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import type { LabView } from '../use-lab-view';
import { checkRows } from './Checks';

/** What stands behind the answer, one tap away: the tool calls, the data of each check, what was said before. */
export function Folds({ view, className, proofs = true }: { view: LabView; className?: string; proofs?: boolean }) {
  const { newest, turns, receipt } = view;
  const steps = newest?.answer?.steps ?? [];
  const usage = newest?.answer?.usage;
  const earlier = turns.slice(0, -1);
  return (
    <Accordion type="multiple" className={className}>
      {proofs && receipt && (
        <AccordionItem value="proofs">
          <AccordionTrigger>Data behind the five checks</AccordionTrigger>
          <AccordionContent className="grid gap-3">
            {checkRows(view).map(({ rule, name, says, based_on }) => (
              <p key={rule}><b className="font-semibold">{name}:</b> {says} <span className="text-muted-foreground">{based_on}</span></p>
            ))}
          </AccordionContent>
        </AccordionItem>
      )}
      {steps.length > 0 && (
        <AccordionItem value="steps">
          <AccordionTrigger>{steps.length} tool {steps.length === 1 ? 'call' : 'calls'} by Genie</AccordionTrigger>
          <AccordionContent>
            <ol className="grid gap-3">
              {steps.map((step, i) => (
                <li key={i} className="flex justify-between gap-4">
                  <span className="min-w-0">
                    {step.says}
                    {step.added.length > 0 && <span className="block text-sm text-muted-foreground">Added from your words: {step.added.join(', ')}</span>}
                  </span>
                  <span className={step.state === 'refused' ? 'text-destructive' : 'text-muted-foreground'}>
                    {step.state === 'refused' ? (step.refusal_code ?? 'Refused') : step.state === 'done' ? 'Done' : 'Running'}
                  </span>
                </li>
              ))}
            </ol>
            {usage && <p className="mt-3 text-sm text-muted-foreground">{usage.model}, {(usage.ms / 1000).toFixed(1)} s, {usage.input_tokens + usage.output_tokens} tokens</p>}
          </AccordionContent>
        </AccordionItem>
      )}
      {earlier.length > 0 && (
        <AccordionItem value="earlier">
          <AccordionTrigger>Earlier in this chat ({earlier.length})</AccordionTrigger>
          <AccordionContent className="grid gap-4">
            {earlier.map(({ id, asked, answer }) => (
              <div key={id}><p className="font-semibold">{asked}</p><p className="text-muted-foreground">{answer?.text}</p></div>
            ))}
          </AccordionContent>
        </AccordionItem>
      )}
    </Accordion>
  );
}
