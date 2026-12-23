import type { Receipt } from '@/contract';
import { BillChecks, BillProofs } from './BillChecks';
import { BillLine, BillTable } from './BillTable';
import { isFriendLine } from './lib/till-state';

const clock = (iso: string) => new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
/** The rules the user named for this order, in the words of the data. */
const askedFor = ({ diet, allergens, unlabelled_allergies }: NonNullable<Receipt['asked_for']>) => [
  ...(diet ? [`diet ${diet}`] : []),
  ...allergens.map((allergen) => `no ${allergen.replace('_', ' ')}`),
  ...unlabelled_allergies.map((food) => `no ${food} (not labelled)`),
].join(', ');

type BillProps = {
  id: string;
  receipt: Receipt;
  expiresAt?: string;
  /** The paper comes out of the slot, in the time that the till gives. Without it the bill simply stands there. */
  prints?: boolean;
  /** The order is placed: the notes move into the fold, so that the road has room. */
  placed?: boolean;
  updatingDishId?: string | null;
  onQty?: (dishId: string, quantity: number) => void;
};

export function Bill({ id, receipt, expiresAt, prints = false, placed = false, updatingDishId, onQty }: BillProps) {
  const { restaurant, delivery } = receipt;
  const serial = id.replace(/^(?:conf|rcpt)[_-]?/i, '').slice(0, 8);
  return (
    <section
      id={`receipt-${id}`}
      aria-label="Order proof receipt"
      className={`bill ${prints ? 'prints' : ''}`}
    >
      <h2>{restaurant.name}</h2>
      <p>{restaurant.city}, {delivery.distance_km} km away</p>
      <BillTable total={receipt.total}>
        {receipt.items.map((line) => (
          <BillLine
            key={line.name}
            line={line}
            busy={updatingDishId === line.dish_id}
            onQty={isFriendLine(line.name) ? undefined : onQty}
          />
        ))}
      </BillTable>
      <BillChecks receipt={receipt} />
      {!placed && <BillNotes receipt={receipt} />}
      <BillProofs receipt={receipt}>{placed && <BillNotes receipt={receipt} />}</BillProofs>
      {expiresAt && <p className="mono-id text-sm">Bill No. {serial}, valid until {clock(expiresAt)}</p>}
    </section>
  );
}

function BillNotes({ receipt: { asked_for, second_question, not_known } }: { receipt: Receipt }) {
  return (
    <>
      {asked_for && <p className="bill-note"><span><b>Asked for in this order:</b> {askedFor(asked_for)}</span></p>}
      {second_question.needed && (
        <p className="once-more"><b>I will ask you once more.</b> {second_question.reasons.join(' ')}</p>
      )}
      <div className="bill-note">
        <b>What the data cannot tell you</b>
        <ul className="grid gap-1.5">
          {not_known.map((note) => <li key={note}>{note}</li>)}
        </ul>
      </div>
    </>
  );
}
