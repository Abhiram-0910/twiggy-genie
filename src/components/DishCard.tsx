import type { DishCard as DishCardType } from '@/contract';
import { VegMark } from './VegMark';

type DishCardProps = {
  dish: DishCardType;
  etaMinutes?: number;
  restaurantName?: string;
  allowed?: boolean;
  why?: string;
  adding?: boolean;
  onAdd?: (dishId: string) => void;
};

export function DishCard({
  dish,
  etaMinutes,
  restaurantName,
  allowed = true,
  why,
  adding = false,
  onAdd,
}: DishCardProps) {
  const spiceText = dish.spice_level === 0 ? 'No spice' : `Spice ${dish.spice_level}/5`;

  return (
    <article className="ledger-card p-[var(--space-md)] flex flex-col justify-between gap-[var(--space-sm)]">
      <div>
        <div className="flex items-start justify-between gap-[var(--space-sm)]">
          <VegMark vegType={dish.veg_type} jainFriendly={dish.jain_friendly} />
          <span className="mono-id text-sm text-[var(--color-muted)]">{dish.dish_id}</span>
        </div>

        <h3 className="mt-[var(--space-xs)] font-sans text-lg font-semibold text-[var(--color-ink)]">
          {dish.name}
        </h3>

        {restaurantName && (
          <p className="mt-[var(--space-3xs)] text-sm text-[var(--color-ink-2)]">{restaurantName}</p>
        )}

        <dl className="mt-[var(--space-sm)] grid grid-cols-2 gap-x-[var(--space-md)] gap-y-[var(--space-2xs)] border-t border-[var(--color-rule)] pt-[var(--space-xs)] text-sm">
          <div>
            <dt className="text-[var(--color-muted)]">Price</dt>
            <dd className="tabular font-semibold text-[var(--color-ink)]">₹{dish.price}</dd>
          </div>
          <div>
            <dt className="text-[var(--color-muted)]">{etaMinutes !== undefined ? 'Arrival' : 'Prep time'}</dt>
            <dd className="tabular font-semibold text-[var(--color-ink)]">
              {etaMinutes !== undefined ? `${etaMinutes} min` : `${dish.prep_minutes} min`}
            </dd>
          </div>
          <div>
            <dt className="text-[var(--color-muted)]">Heat</dt>
            <dd className="text-[var(--color-ink)]">{spiceText}</dd>
          </div>
          <div>
            <dt className="text-[var(--color-muted)]">Rating</dt>
            <dd className="tabular text-[var(--color-ink)]">{dish.rating.toFixed(1)}</dd>
          </div>
        </dl>

        <p className="mt-[var(--space-xs)] text-sm text-[var(--color-ink-2)]">
          Allergens listed: {dish.allergens.length > 0 ? dish.allergens.join(', ') : 'none listed'}
        </p>

        {!allowed && why && (
          <p className="mt-[var(--space-xs)] rounded-[var(--radius-sm)] bg-[var(--color-error-soft)] px-[var(--space-sm)] py-[var(--space-xs)] text-sm font-semibold text-[var(--color-error)]">
            {why}
          </p>
        )}
      </div>

      {onAdd && (
        <div className="pt-[var(--space-2xs)]">
          <button
            type="button"
            disabled={!allowed || adding}
            aria-busy={adding}
            onClick={() => onAdd(dish.dish_id)}
            className="btn-quiet w-full min-h-11"
          >
            {!allowed ? 'Blocked by profile' : adding ? 'Adding…' : 'Add to cart'}
          </button>
        </div>
      )}
    </article>
  );
}
