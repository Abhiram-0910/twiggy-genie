import type { ChatReceipt, Preview, Receipt } from '@/contract';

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

function ChecksList({ checks }: { checks: Receipt['checks'] }) {
  return (
    <ul className="mt-[var(--space-sm)] flex flex-col gap-[var(--space-sm)] list-none p-0 m-0">
      {checks.map((check) => (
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
  );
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
  const passedCount = receipt.checks.filter((c) => c.passed).length;
  const checksSummary = `${passedCount} of ${receipt.checks.length} checks passed`;

  return (
    <section
      aria-label="Order proof receipt"
      className="bill-book p-[var(--space-lg)]"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-[var(--space-sm)] border-b border-[var(--color-bill-rule)] pb-[var(--space-sm)]">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-[var(--color-accent)]">Customer bill copy</p>
          <h2 className="mt-[var(--space-3xs)] text-xl font-bold text-[var(--color-ink)]">
            Proof receipt for {receipt.restaurant.name}
          </h2>
          <p className="mt-[var(--space-3xs)] text-sm text-[var(--color-ink-2)]">
            {receipt.restaurant.city}, {receipt.restaurant.cuisine}, open {receipt.restaurant.open_hours}
          </p>
        </div>
        <div className="sm:text-right">
          <p className="tabular text-sm font-semibold text-[var(--color-ink)]">Valid until {expiryTime}</p>
          <p className="mono-id text-xs text-[var(--color-muted)]">Bill #{refId.slice(0, 14)}</p>
        </div>
      </div>

      <div className="mt-[var(--space-md)]">
        <h3 className="font-sans text-base font-semibold text-[var(--color-ink)]">Dishes in this order</h3>
        <ul className="mt-[var(--space-xs)] divide-y divide-[var(--color-rule)] list-none p-0 m-0">
          {receipt.items.map((item) => (
            <li
              key={item.dish_id}
              className="flex items-start justify-between gap-[var(--space-md)] py-[var(--space-xs)] text-sm"
            >
              <div className="min-w-0">
                <span className="text-[var(--color-ink)]">
                  <span className="tabular font-semibold">{item.quantity}x</span> {item.name}
                </span>
                <details className="mt-[var(--space-3xs)] text-xs text-[var(--color-muted)]">
                  <summary className="cursor-pointer select-none inline-block py-[var(--space-3xs)]">
                    Details
                  </summary>
                  <span className="mono-id block pt-[var(--space-3xs)]">Dish ID: {item.dish_id}</span>
                </details>
              </div>
              <span className="tabular shrink-0 font-semibold text-[var(--color-ink)]">₹{item.line_total}</span>
            </li>
          ))}
        </ul>

        <div className="mt-[var(--space-xs)] flex items-baseline justify-between border-t-2 border-b-2 border-[var(--color-ink)] py-[var(--space-xs)]">
          <span className="text-base font-semibold text-[var(--color-ink)]">Total (dishes only)</span>
          <span className="mono-id text-xl font-semibold text-[var(--color-ink)]">₹{receipt.total}</span>
        </div>
      </div>

      <dl className="mt-[var(--space-md)] grid grid-cols-1 gap-[var(--space-xs)] border-b border-[var(--color-rule)] pb-[var(--space-sm)] sm:grid-cols-3 text-sm">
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
        <div className="mt-[var(--space-md)] border-b border-[var(--color-rule)] pb-[var(--space-md)]">
          <h3 className="font-sans text-base font-semibold text-[var(--color-ink)]">Asked for in this order</h3>
          <ul className="mt-[var(--space-xs)] flex flex-col gap-[var(--space-2xs)] list-disc pl-5 m-0 text-sm text-[var(--color-ink)]">
            {askedRules(receipt.asked_for).map((rule) => <li key={rule}>{rule}</li>)}
          </ul>
        </div>
      )}

      <div className="mt-[var(--space-md)]">
        <details className="md:hidden rounded-[var(--radius-sm)] bg-[var(--color-paper-2)] p-[var(--space-sm)]">
          <summary className="cursor-pointer select-none font-sans text-sm font-semibold text-[var(--color-ink)] flex items-center justify-between gap-[var(--space-xs)]">
            <span>{checksSummary}</span>
            <span className="text-xs font-normal text-[var(--color-accent)]">View checks</span>
          </summary>
          <ChecksList checks={receipt.checks} />
        </details>

        <div className="hidden md:block">
          <h3 className="font-sans text-base font-semibold text-[var(--color-ink)]">
            Five checks verified in code
          </h3>
          <ChecksList checks={receipt.checks} />
        </div>
      </div>

      <div className="mt-[var(--space-md)] rounded-[var(--radius-sm)] border border-dashed border-[var(--color-warn)] bg-[var(--color-warn-soft)] p-[var(--space-md)]">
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
