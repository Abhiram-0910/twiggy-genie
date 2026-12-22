import type { ChatReceipt, Preview } from '@/contract';

type ProofReceiptProps = {
  preview?: Preview;
  chatReceipt?: ChatReceipt;
};

const RULE_NAMES: Record<Preview['receipt']['checks'][number]['rule'], string> = {
  diet: 'Diet',
  allergens: 'Allergens',
  open: 'Kitchen status',
  total: 'Order total',
  eta: 'Delivery estimate',
};

/** The rules the user named for this order, in the words of the data. */
function askedRules({ diet, allergens, unlabelled_allergies }: NonNullable<Preview['receipt']['asked_for']>): string[] {
  return [
    ...(diet ? [`Diet: ${diet}`] : []),
    ...allergens.map((allergen) => `No ${allergen.replace('_', ' ')}`),
    ...unlabelled_allergies.map((food) => `No ${food} (not labelled)`),
  ];
}

export function ProofReceipt({ preview, chatReceipt }: ProofReceiptProps) {
  const source = preview ?? chatReceipt;
  if (!source) return null;
  const { receipt, expires_at } = source;
  const refId = preview ? preview.confirmation_id : chatReceipt!.receipt_id;
  const expiryTime = new Date(expires_at).toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <section
      aria-label="Order proof receipt"
      className="ledger-card p-[var(--space-lg)]"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-[var(--space-sm)] border-b border-[var(--color-rule)] pb-[var(--space-sm)]">
        <div>
          <h2 className="text-xl font-semibold text-[var(--color-ink)]">
            Proof receipt for {receipt.restaurant.name}
          </h2>
          <p className="mt-[var(--space-3xs)] text-sm text-[var(--color-ink-2)]">
            {receipt.restaurant.city}, {receipt.restaurant.cuisine}, open {receipt.restaurant.open_hours}
          </p>
        </div>
        <div className="sm:text-right">
          <p className="tabular text-sm text-[var(--color-muted)]">Valid until {expiryTime}</p>
          <p className="mono-id text-xs text-[var(--color-muted)]">{refId.slice(0, 14)}…</p>
        </div>
      </div>

      <div className="mt-[var(--space-md)]">
        <h3 className="font-sans text-base font-semibold text-[var(--color-ink)]">Dishes in this order</h3>
        <ul className="mt-[var(--space-xs)] divide-y divide-[var(--color-rule)] list-none p-0 m-0">
          {receipt.items.map((item) => (
            <li
              key={item.dish_id}
              className="flex items-baseline justify-between gap-[var(--space-md)] py-[var(--space-xs)] text-sm"
            >
              <span className="text-[var(--color-ink)]">
                <span className="tabular font-semibold">{item.quantity}x</span> {item.name}{' '}
                <span className="mono-id text-[var(--color-muted)]">({item.dish_id})</span>
              </span>
              <span className="tabular font-semibold text-[var(--color-ink)]">₹{item.line_total}</span>
            </li>
          ))}
        </ul>

        <div className="mt-[var(--space-xs)] flex items-baseline justify-between border-t-2 border-[var(--color-ink)] pt-[var(--space-xs)]">
          <span className="text-base font-semibold text-[var(--color-ink)]">Total (dishes only)</span>
          <span className="tabular text-xl font-semibold text-[var(--color-ink)]">₹{receipt.total}</span>
        </div>
      </div>

      <dl className="mt-[var(--space-md)] grid grid-cols-1 gap-[var(--space-xs)] border-t border-[var(--color-rule)] pt-[var(--space-sm)] sm:grid-cols-3 text-sm">
        <div>
          <dt className="text-[var(--color-muted)]">Estimated arrival</dt>
          <dd className="tabular font-semibold text-[var(--color-ink)]">
            {receipt.delivery.eta_minutes} min ({receipt.delivery.prep_minutes} prep + {receipt.delivery.travel_minutes} travel)
          </dd>
        </div>
        <div>
          <dt className="text-[var(--color-muted)]">Straight distance</dt>
          <dd className="tabular font-semibold text-[var(--color-ink)]">{receipt.delivery.distance_km} km</dd>
        </div>
        <div>
          <dt className="text-[var(--color-muted)]">Measured to</dt>
          <dd className="text-[var(--color-ink)]">
            {receipt.delivery.measured_to === 'address' && receipt.delivery.address
              ? receipt.delivery.address
              : 'City middle (no map coordinates)'}
          </dd>
        </div>
      </dl>

      {receipt.asked_for && (
        <div className="mt-[var(--space-md)] border-t border-[var(--color-rule)] pt-[var(--space-md)]">
          <h3 className="font-sans text-base font-semibold text-[var(--color-ink)]">Asked for in this order</h3>
          <ul className="mt-[var(--space-xs)] flex flex-col gap-[var(--space-2xs)] list-disc pl-5 m-0 text-sm text-[var(--color-ink)]">
            {askedRules(receipt.asked_for).map((rule) => <li key={rule}>{rule}</li>)}
          </ul>
        </div>
      )}

      <div className="mt-[var(--space-md)] border-t border-[var(--color-rule)] pt-[var(--space-md)]">
        <h3 className="font-sans text-base font-semibold text-[var(--color-ink)]">
          Five checks verified in code
        </h3>
        <ul className="mt-[var(--space-sm)] flex flex-col gap-[var(--space-sm)] list-none p-0 m-0">
          {receipt.checks.map((check) => (
            <li
              key={check.rule}
              className="border-b border-[var(--color-rule)] pb-[var(--space-sm)] last:border-b-0 last:pb-0"
            >
              <div className="flex items-start gap-[var(--space-xs)]">
                {check.passed ? (
                  <svg viewBox="0 0 20 20" className="mt-0.5 h-5 w-5 shrink-0 text-[var(--color-ok)]" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                    <path d="M4 10.5l4 4 8-9" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                ) : (
                  <svg viewBox="0 0 20 20" className="mt-0.5 h-5 w-5 shrink-0 text-[var(--color-error)]" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                    <path d="M5 5l10 10M15 5L5 15" strokeLinecap="round" />
                  </svg>
                )}
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[var(--color-ink)]">
                    {RULE_NAMES[check.rule]}: {check.says}
                  </p>
                  <p className="mt-[var(--space-3xs)] text-sm text-[var(--color-ink-2)]">
                    Data behind this check: {check.based_on}
                  </p>
                </div>
              </div>
            </li>
          ))}
        </ul>
      </div>

      <div className="mt-[var(--space-md)] rounded-[var(--radius-sm)] bg-[var(--color-warn-soft)] p-[var(--space-md)]">
        <h3 className="font-sans text-base font-semibold text-[var(--color-warn)]">
          What the data cannot tell you
        </h3>
        <ul className="mt-[var(--space-xs)] flex flex-col gap-[var(--space-xs)] list-disc pl-5 m-0 text-sm text-[var(--color-ink)]">
          {receipt.not_known.map((note, idx) => (
            <li key={idx}>{note}</li>
          ))}
        </ul>
      </div>

      {receipt.second_question.needed && (
        <div className="mt-[var(--space-md)] rounded-[var(--radius-sm)] bg-[var(--color-paper-2)] p-[var(--space-md)]">
          <h3 className="font-sans text-base font-semibold text-[var(--color-ink)]">
            Extra confirmation required
          </h3>
          <ul className="mt-[var(--space-xs)] flex flex-col gap-[var(--space-2xs)] list-disc pl-5 m-0 text-sm text-[var(--color-ink)]">
            {receipt.second_question.reasons.map((reason, idx) => (
              <li key={idx}>{reason}</li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
