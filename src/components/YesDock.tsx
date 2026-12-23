import type { Refusal } from '@/contract';

type YesDockProps = {
  total: number;
  placing: boolean;
  /** Genie is still at work, so a yes would come too early. */
  busy: boolean;
  onYes: () => void;
  second?: { refusal: Refusal; onYes: (confirmationId: string) => void; onHold: () => void } | null;
};

export function YesDock({ total, placing, busy, onYes, second }: YesDockProps) {
  const secondId = second?.refusal.confirmation_id;
  if (!second || !secondId) {
    return (
      <div className="yes-dock">
        <button type="button" data-yes-button="true" disabled={busy || placing} aria-busy={placing} onClick={onYes} className="btn-primary yes">
          {placing ? 'Placing order…' : `Yes, order for ₹${total}`}
        </button>
      </div>
    );
  }
  return (
    <div role="alertdialog" aria-labelledby="once-more-title" className="yes-dock once-more">
      <h3 id="once-more-title" className="text-lg font-bold">Order for ₹{total} anyway?</h3>
      <p>{second.refusal.message}</p>
      <div className="mt-3 mb-2 flex flex-wrap gap-3">
        <button type="button" disabled={placing} aria-busy={placing} onClick={() => second.onYes(secondId)} className="btn-primary">
          {placing ? 'Placing order…' : `Yes, confirm ₹${total}`}
        </button>
        <button type="button" disabled={placing} onClick={second.onHold} className="btn-quiet">Hold on</button>
      </div>
    </div>
  );
}
