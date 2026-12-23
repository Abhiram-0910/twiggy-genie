import type { LabView } from '../use-lab-view';

/** What the bill must say in words: a second question that will come, and what the data cannot tell. */
export function Notes({ view: { receipt, order } }: { view: LabView }) {
  if (!receipt) return null;
  const { second_question, not_known } = receipt;
  return (
    <div className="grid gap-3">
      {second_question.needed && !order && (
        <p className="rounded-sm bg-warn-soft px-3 py-2 text-warn"><b className="font-semibold">I will ask you once more.</b> {second_question.reasons.join(' ')}</p>
      )}
      {not_known.length > 0 && (
        <div className="text-sm text-muted-foreground">
          <p className="font-semibold">What the data cannot tell</p>
          {not_known.map((note) => <p key={note}>{note}</p>)}
        </div>
      )}
    </div>
  );
}
