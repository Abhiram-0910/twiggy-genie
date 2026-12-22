import Link from 'next/link';
import type { Refusal } from '@/contract';

type RefusalBannerProps = {
  refusal: Refusal;
  onReplaceCart?: () => void;
  replacing?: boolean;
};

const CODE_LABELS: Record<string, string> = {
  PROFILE_MISSING: 'Profile incomplete',
  UNAUTHENTICATED: 'Sign-in required',
  DIET_CONFLICT: 'Diet rule blocked',
  ALLERGEN_CONFLICT: 'Allergen rule blocked',
  RESTAURANT_CLOSED: 'Restaurant closed',
  OUT_OF_AREA: 'Outside delivery city',
  OTHER_RESTAURANT_IN_CART: 'Another restaurant in cart',
  CART_EMPTY: 'Cart is empty',
  OVER_LIMIT: 'Over rupee limit',
  TOO_SLOW: 'Slower than requested time',
  SECOND_CONFIRMATION_NEEDED: 'Second confirmation needed',
  CONFIRMATION_INVALID: 'Confirmation invalid',
  CONFIRMATION_EXPIRED: 'Confirmation expired',
  CONFIRMATION_USED: 'Confirmation already used',
  CART_CHANGED: 'Cart or profile changed',
  CANNOT_CANCEL: 'Cannot cancel now',
  TEMPORARY_ERROR: 'Service unavailable',
  INVALID_INPUT: 'Invalid request',
  NOT_FOUND: 'Not found',
  RATE_LIMITED: 'Too many requests',
};

export function RefusalBanner({ refusal, onReplaceCart, replacing = false }: RefusalBannerProps) {
  const label = CODE_LABELS[refusal.code] ?? refusal.code;

  return (
    <div
      role="alert"
      className="rounded-[var(--radius-card)] border border-[var(--color-error)] bg-[var(--color-error-soft)] p-[var(--space-md)] text-[var(--color-ink)]"
    >
      <p className="text-sm font-semibold text-[var(--color-error)]">{label}</p>
      <p className="mt-[var(--space-2xs)] text-base text-[var(--color-ink)]">{refusal.message}</p>

      {refusal.code === 'PROFILE_MISSING' && (
        <div className="mt-[var(--space-sm)]">
          <Link href="/profile" className="btn-quiet min-h-11 px-[var(--space-md)] text-sm">
            Complete profile
          </Link>
        </div>
      )}

      {refusal.code === 'UNAUTHENTICATED' && (
        <div className="mt-[var(--space-sm)] flex flex-wrap gap-[var(--space-sm)]">
          <Link href="/" className="btn-quiet min-h-11 px-[var(--space-md)] text-sm">
            Try as guest
          </Link>
          <Link href="/login" className="btn-quiet min-h-11 px-[var(--space-md)] text-sm">
            Log in
          </Link>
        </div>
      )}

      {refusal.code === 'OTHER_RESTAURANT_IN_CART' && onReplaceCart && (
        <div className="mt-[var(--space-sm)]">
          <button
            type="button"
            onClick={onReplaceCart}
            disabled={replacing}
            aria-busy={replacing}
            className="btn-quiet min-h-11 px-[var(--space-md)] text-sm"
          >
            {replacing ? 'Replacing cart…' : 'Start fresh with this restaurant'}
          </button>
        </div>
      )}
    </div>
  );
}
