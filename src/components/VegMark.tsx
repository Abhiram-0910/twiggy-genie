import type { Dish } from '@/contract';

type VegMarkProps = {
  vegType: Dish['veg_type'];
  jainFriendly?: boolean;
};

const LABELS: Record<Dish['veg_type'], { text: string; colorClass: string }> = {
  veg: { text: 'Veg', colorClass: 'text-[var(--color-veg)] border-[var(--color-veg)]' },
  egg: { text: 'Egg', colorClass: 'text-[var(--color-egg)] border-[var(--color-egg)]' },
  nonveg: { text: 'Non-veg', colorClass: 'text-[var(--color-nonveg)] border-[var(--color-nonveg)]' },
};

export function VegMark({ vegType, jainFriendly = false }: VegMarkProps) {
  const { text, colorClass } = LABELS[vegType];

  return (
    <span className="inline-flex items-center gap-[var(--space-xs)]">
      <span className="inline-flex items-center gap-[var(--space-2xs)] text-sm font-semibold text-[var(--color-ink)]">
        <span
          className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-xs border-2 ${colorClass}`}
          aria-hidden="true"
        >
          {vegType === 'nonveg' ? (
            <svg viewBox="0 0 10 10" className="h-2.5 w-2.5 fill-current">
              <polygon points="5,1.5 8.8,8.5 1.2,8.5" />
            </svg>
          ) : (
            <svg viewBox="0 0 10 10" className="h-2.5 w-2.5 fill-current">
              <circle cx="5" cy="5" r="3.5" />
            </svg>
          )}
        </span>
        <span>{text}</span>
      </span>
      {jainFriendly && (
        <span className="rounded-xs bg-[var(--color-accent-soft)] px-[var(--space-xs)] py-[var(--space-3xs)] text-sm text-[var(--color-accent)]">
          Jain
        </span>
      )}
    </span>
  );
}
