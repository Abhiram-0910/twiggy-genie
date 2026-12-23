import type { Order, OrderStatus, PersonBill } from '@/contract';

type OrderTrackerProps = {
  order: Order;
  people?: PersonBill[];
  cancelling?: boolean;
  onCancel?: (orderId: string) => void;
};

const STEPS: { status: OrderStatus; label: string }[] = [
  { status: 'PLACED', label: 'Placed' },
  { status: 'ACCEPTED', label: 'Accepted' },
  { status: 'PREPARING', label: 'Preparing' },
  { status: 'OUT_FOR_DELIVERY', label: 'Out for delivery' },
  { status: 'DELIVERED', label: 'Delivered' },
];

export function OrderTracker({ order, people, cancelling = false, onCancel }: OrderTrackerProps) {
  const activeIdx = STEPS.findIndex((s) => s.status === order.status);
  const placedTime = new Date(order.placed_at).toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const groupPeople = people && people.length > 1 ? people : null;

  return (
    <article className="ledger-card p-[var(--space-lg)]">
      <div className="flex flex-wrap items-start justify-between gap-[var(--space-sm)] border-b border-[var(--color-rule)] pb-[var(--space-sm)]">
        <div className="min-w-0">
          <span className="inline-block rounded-[var(--radius-sm)] bg-[var(--color-warn-soft)] px-[var(--space-sm)] py-[var(--space-2xs)] text-sm font-semibold text-[var(--color-warn)]">
            Order simulator (runs faster than real life)
          </span>
          <h2 className="mt-[var(--space-xs)] text-xl font-semibold text-[var(--color-ink)]">
            {order.restaurant.name}
          </h2>
          <p className="mt-[var(--space-3xs)] tabular text-sm text-[var(--color-muted)]">
            Order <span className="mono-id">{order.order_id}</span> placed at {placedTime}
          </p>
        </div>

        <div className="shrink-0 sm:text-right">
          <p className="tabular text-xl font-semibold text-[var(--color-ink)]">₹{order.total}</p>
          <p className="tabular text-sm text-[var(--color-ink-2)]">ETA {order.eta_minutes} min</p>
        </div>
      </div>

      {order.status === 'CANCELLED' ? (
        <div className="mt-[var(--space-md)] rounded-[var(--radius-sm)] bg-[var(--color-error-soft)] p-[var(--space-sm)]">
          <p className="text-base font-semibold text-[var(--color-error)]">Status: Cancelled</p>
          <p className="mt-[var(--space-2xs)] text-sm text-[var(--color-ink)]">This simulated order was cancelled.</p>
        </div>
      ) : (
        <div className="mt-[var(--space-md)]">
          <ol className="grid grid-cols-1 gap-[var(--space-xs)] sm:grid-cols-5 list-none p-0 m-0">
            {STEPS.map((step, index) => {
              const reached = activeIdx >= index;
              const current = activeIdx === index;
              return (
                <li
                  key={step.status}
                  aria-current={current ? 'step' : undefined}
                  className={`rounded-[var(--radius-sm)] border-b-2 p-[var(--space-xs)] text-sm ${
                    current
                      ? 'border-[var(--color-accent)] bg-[var(--color-accent-soft)] font-semibold text-[var(--color-ink)]'
                      : reached
                        ? 'border-[var(--color-ok)] bg-[var(--color-ok-soft)] text-[var(--color-ink)]'
                        : 'border-[var(--color-rule)] bg-[var(--color-paper-2)] text-[var(--color-muted)]'
                  }`}
                >
                  {step.label}
                </li>
              );
            })}
          </ol>

          {order.next_status && order.seconds_to_next !== null && (
            <p className="mt-[var(--space-sm)] tabular text-sm text-[var(--color-ink-2)]">
              Next simulator step: {order.next_status} in about {order.seconds_to_next}s.
            </p>
          )}
        </div>
      )}

      {groupPeople ? (
        <div className="mt-[var(--space-md)] border-t border-[var(--color-rule)] pt-[var(--space-sm)] flex flex-col gap-[var(--space-sm)]">
          <p className="text-sm font-semibold text-[var(--color-ink)]">Who ordered what</p>
          {groupPeople.map((person) => (
            <div key={person.number} className="ledger-well p-[var(--space-xs)] sm:p-[var(--space-sm)]">
              <div className="flex items-baseline justify-between gap-[var(--space-xs)]">
                <span className="min-w-0 break-words text-sm font-semibold text-[var(--color-ink)]">
                  {person.name ?? person.label}
                </span>
                <span className="tabular shrink-0 text-sm font-semibold text-[var(--color-ink)]">₹{person.total}</span>
              </div>
              {person.lines.length > 0 ? (
                <ul className="mt-[var(--space-3xs)] divide-y divide-[var(--color-rule)] list-none p-0 m-0 text-xs sm:text-sm">
                  {person.lines.map((item, idx) => (
                    <li key={`${item.dish_id}-${idx}`} className="flex justify-between gap-[var(--space-xs)] py-[var(--space-3xs)]">
                      <span className="min-w-0 break-words text-[var(--color-ink)]">
                        <span className="tabular font-semibold">{item.quantity}x</span> {item.name}
                      </span>
                      <span className="tabular shrink-0 text-[var(--color-ink)]">₹{item.line_total}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-[var(--space-3xs)] text-xs text-[var(--color-muted)]">No dishes added.</p>
              )}
            </div>
          ))}
        </div>
      ) : (
        <ul className="mt-[var(--space-md)] divide-y divide-[var(--color-rule)] border-t border-[var(--color-rule)] list-none p-0 m-0 text-sm">
          {order.items.map((item, idx) => (
            <li key={`${item.dish_id}-${idx}`} className="flex justify-between py-[var(--space-xs)]">
              <span className="text-[var(--color-ink)]">
                <span className="tabular font-semibold">{item.quantity}x</span> {item.name}
              </span>
              <span className="tabular text-[var(--color-ink)]">₹{item.unit_price * item.quantity}</span>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-[var(--space-sm)] flex flex-wrap items-center justify-between gap-[var(--space-sm)] border-t border-[var(--color-rule)] pt-[var(--space-sm)]">
        <p className="text-sm text-[var(--color-ink-2)]">
          Delivery point: {order.address ?? 'City middle (no map coordinates)'}
        </p>

        {order.can_cancel && onCancel && (
          <button
            type="button"
            disabled={cancelling}
            aria-busy={cancelling}
            onClick={() => onCancel(order.order_id)}
            className="btn-danger min-h-11"
          >
            {cancelling ? 'Cancelling…' : 'Cancel order'}
          </button>
        )}
      </div>
    </article>
  );
}
