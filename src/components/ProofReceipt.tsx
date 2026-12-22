import type { ChatReceipt, Preview, Receipt, ReceiptCheck } from '@/contract';

type ProofReceiptProps = {
  preview?: Preview;
  chatReceipt?: ChatReceipt;
  isExample?: boolean;
};

const RULE_NAMES: Record<ReceiptCheck['rule'], string> = {
  diet: 'Diet',
  allergens: 'Allergens',
  open: 'Kitchen status',
  total: 'Order total',
  eta: 'Delivery estimate',
};

const TICK_NAMES: Record<ReceiptCheck['rule'], string> = {
  diet: 'Diet',
  allergens: 'Allergens',
  open: 'Open',
  total: 'Total',
  eta: 'ETA',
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
    <ul className="mt-[var(--space-xs)] flex flex-col gap-[var(--space-xs)] list-none p-0 m-0 border-t border-[var(--color-bill-rule)] pt-[var(--space-xs)]">
      {checks.map((check) => (
        <li
          key={check.rule}
          className="border-b border-[var(--color-rule)] pb-[var(--space-xs)] last:border-b-0 last:pb-0"
        >
          <div className="flex items-start gap-[var(--space-xs)]">
            {check.passed ? (
              <svg viewBox="0 0 20 20" className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-ok)]" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M4 10.5l4 4 8-9" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            ) : (
              <svg viewBox="0 0 20 20" className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-error)]" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M5 5l10 10M15 5L5 15" strokeLinecap="round" />
              </svg>
            )}
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-semibold text-[var(--color-ink)]">
                {RULE_NAMES[check.rule]}: {check.says}
              </p>
              <p className="mt-[var(--space-3xs)] text-xs text-[var(--color-ink-2)]">
                Data behind this check: {check.based_on}
              </p>
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}

export function ProofReceipt({ preview, chatReceipt, isExample = false }: ProofReceiptProps) {
  const source = preview ?? chatReceipt;
  if (!source) return null;
  const { receipt, expires_at } = source;
  const refId = preview ? preview.confirmation_id : chatReceipt!.receipt_id;
  const serial = (refId.replace(/^(?:conf|rcpt|ex)[_-]?/i, '').slice(0, 8) || refId.slice(0, 8));
  const expiryTime = new Date(expires_at).toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
  });
  const passedCount = receipt.checks.filter((c) => c.passed).length;
  const checksSummary = `${passedCount} of ${receipt.checks.length} checks passed`;
  const asked = receipt.asked_for ? askedRules(receipt.asked_for) : [];

  return (
    <section
      aria-label="Order proof receipt"
      className="bill-book"
    >
      <div className="bill-perforation" aria-hidden="true" />
      <div className="p-[var(--space-xs)] sm:p-[var(--space-sm)]">
        <div className="flex flex-wrap items-baseline justify-between gap-x-[var(--space-sm)] gap-y-[var(--space-3xs)] border-b border-[var(--color-bill-rule)] pb-[var(--space-2xs)]">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-[var(--color-ink)] leading-tight">
              {receipt.restaurant.name}
            </h2>
            <p className="text-xs text-[var(--color-ink-2)] leading-snug">
              {receipt.restaurant.city}, {receipt.restaurant.cuisine}, open {receipt.restaurant.open_hours}
            </p>
          </div>
          <div className="sm:text-right flex sm:block items-baseline gap-[var(--space-xs)] shrink-0">
            <p className="mono-id text-xs sm:text-sm font-semibold text-[var(--color-accent)]">
              {isExample ? 'Example cash memo' : 'Cash memo'} No. {serial}
            </p>
            <p className="tabular text-xs text-[var(--color-ink-2)]">
              {isExample ? 'Sample from catalog' : `Valid until ${expiryTime}`}
            </p>
          </div>
        </div>

        <div className="mt-[var(--space-2xs)]">
          <table className="w-full table-fixed border-collapse border border-[var(--color-bill-rule)] text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-[var(--color-bill-rule)] bg-[var(--color-bill-stub)] text-[var(--color-accent)]">
                <th scope="col" className="w-7 border-r border-[var(--color-bill-rule)] px-1 py-0.5 text-center font-semibold">
                  No.
                </th>
                <th scope="col" className="border-r border-[var(--color-bill-rule)] px-1.5 sm:px-2 py-0.5 text-left font-semibold">
                  Particulars
                </th>
                <th scope="col" className="w-9 border-r border-[var(--color-bill-rule)] px-1 py-0.5 text-right font-semibold">
                  Qty
                </th>
                <th scope="col" className="w-13 sm:w-16 border-r border-[var(--color-bill-rule)] px-1 py-0.5 text-right font-semibold">
                  Rate
                </th>
                <th scope="col" className="w-15 sm:w-20 px-1.5 sm:px-2 py-0.5 text-right font-semibold">
                  Amount
                </th>
              </tr>
            </thead>
            <tbody>
              {receipt.items.map((item, idx) => (
                <tr key={item.dish_id} className="border-b border-[var(--color-bill-rule)] align-top">
                  <td className="tabular border-r border-[var(--color-bill-rule)] px-1 py-1 text-center text-[var(--color-ink-2)]">
                    {idx + 1}
                  </td>
                  <td className="border-r border-[var(--color-bill-rule)] px-1.5 sm:px-2 py-1 text-[var(--color-ink)] min-w-0 break-words">
                    <span className="font-semibold">{item.name}</span>
                    <details className="inline-block ml-[var(--space-xs)] text-xs text-[var(--color-muted)] align-baseline">
                      <summary className="cursor-pointer select-none inline-block">
                        Details
                      </summary>
                      <span className="mono-id block pt-[var(--space-3xs)]">Dish ID: {item.dish_id}</span>
                    </details>
                  </td>
                  <td className="tabular border-r border-[var(--color-bill-rule)] px-1 py-1 text-right text-[var(--color-ink)]">
                    {item.quantity}
                  </td>
                  <td className="tabular border-r border-[var(--color-bill-rule)] px-1 py-1 text-right text-[var(--color-ink-2)]">
                    ₹{item.unit_price}
                  </td>
                  <td className="tabular px-1.5 sm:px-2 py-1 text-right font-semibold text-[var(--color-ink)]">
                    ₹{item.line_total}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-b-2 border-[var(--color-ink)] bg-[var(--color-bill-stub)]">
                <td colSpan={4} className="border-r border-[var(--color-bill-rule)] px-1.5 sm:px-2 py-1 text-right text-xs sm:text-sm font-semibold text-[var(--color-ink)]">
                  Total (dishes only)
                </td>
                <td className="mono-id px-1.5 sm:px-2 py-1 text-right text-sm sm:text-base font-semibold text-[var(--color-ink)]">
                  ₹{receipt.total}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>

        <dl className="mt-[var(--space-2xs)] grid grid-cols-3 gap-[var(--space-xs)] border-b border-[var(--color-bill-rule)] pb-[var(--space-2xs)] text-xs">
          <div className="min-w-0">
            <dt className="text-[var(--color-muted)]">Arrival</dt>
            <dd className="tabular font-semibold text-[var(--color-ink)]">
              {receipt.delivery.eta_minutes} min ({receipt.delivery.prep_minutes}+{receipt.delivery.travel_minutes})
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-[var(--color-muted)]">Distance</dt>
            <dd className="tabular font-semibold text-[var(--color-ink)]">{receipt.delivery.distance_km} km</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-[var(--color-muted)]">Measured to</dt>
            <dd className="text-[var(--color-ink)] truncate" title={receipt.delivery.address ?? 'City middle (no map coordinates)'}>
              {receipt.delivery.measured_to === 'address' && receipt.delivery.address
                ? receipt.delivery.address
                : 'City middle'}
            </dd>
          </div>
        </dl>

        {asked.length > 0 && (
          <p className="mt-[var(--space-2xs)] border-b border-[var(--color-bill-rule)] pb-[var(--space-2xs)] text-xs text-[var(--color-ink)] leading-snug">
            <span className="font-semibold">Asked for in this order:</span> {asked.join(', ')}
          </p>
        )}

        <div className="mt-[var(--space-2xs)]">
          <details className="rounded-[var(--radius-sm)] bg-[var(--color-bill-stub)] border border-[var(--color-bill-rule)] px-[var(--space-xs)] py-[var(--space-3xs)]">
            <summary
              aria-label={checksSummary}
              className="cursor-pointer select-none font-sans text-xs font-semibold text-[var(--color-ink)] flex flex-wrap items-center justify-between gap-x-[var(--space-xs)] gap-y-[var(--space-3xs)] py-[var(--space-3xs)]"
            >
              <span className="flex flex-wrap items-center gap-x-[var(--space-xs)] gap-y-[var(--space-3xs)]">
                {receipt.checks.map((check) => (
                  <span key={check.rule} className="inline-flex items-center gap-[var(--space-3xs)] whitespace-nowrap">
                    {check.passed ? (
                      <svg viewBox="0 0 20 20" className="h-3.5 w-3.5 shrink-0 text-[var(--color-ok)]" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
                        <path d="M4 10.5l4 4 8-9" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    ) : (
                      <svg viewBox="0 0 20 20" className="h-3.5 w-3.5 shrink-0 text-[var(--color-error)]" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
                        <path d="M5 5l10 10M15 5L5 15" strokeLinecap="round" />
                      </svg>
                    )}
                    <span>{TICK_NAMES[check.rule]}</span>
                  </span>
                ))}
              </span>
              <span className="text-xs font-semibold text-[var(--color-accent)] whitespace-nowrap">
                {checksSummary}
              </span>
            </summary>
            <ChecksList checks={receipt.checks} />
          </details>
        </div>

        <div className="mt-[var(--space-2xs)] rounded-[var(--radius-sm)] border border-dashed border-[var(--color-warn)] bg-[var(--color-warn-soft)] px-[var(--space-xs)] py-[var(--space-2xs)]">
          <p className="text-xs font-semibold text-[var(--color-warn)] leading-tight">What the data cannot tell you</p>
          <ul className="mt-[var(--space-3xs)] flex flex-col gap-0 list-disc pl-4 m-0 text-xs leading-snug text-[var(--color-ink)]">
            {receipt.not_known.map((note, idx) => (
              <li key={idx}>{note}</li>
            ))}
          </ul>
        </div>

        {receipt.second_question.needed && (
          <div className="mt-[var(--space-xs)] rounded-[var(--radius-sm)] bg-[var(--color-paper-2)] px-[var(--space-xs)] py-[var(--space-2xs)]">
            <p className="text-xs font-semibold text-[var(--color-ink)]">Extra confirmation required</p>
            <ul className="mt-[var(--space-3xs)] flex flex-col gap-[var(--space-3xs)] list-disc pl-4 m-0 text-xs text-[var(--color-ink)]">
              {receipt.second_question.reasons.map((reason, idx) => (
                <li key={idx}>{reason}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}