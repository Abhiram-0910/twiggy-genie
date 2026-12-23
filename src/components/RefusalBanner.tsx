import Link from 'next/link';
import type { Refusal } from '@/contract';

type RefusalBannerProps = {
  refusal: Refusal;
  onReplaceCart?: () => void;
  replacing?: boolean;
  onClose?: () => void;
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

export function RefusalBanner({ refusal, onReplaceCart, replacing = false, onClose }: RefusalBannerProps) {
  const { code, message } = refusal;
  const actions = [
    code === 'PROFILE_MISSING' && <Link key="profile" href="/profile" className="btn-quiet">Complete profile</Link>,
    code === 'UNAUTHENTICATED' && <Link key="guest" href="/" className="btn-quiet">Try as guest</Link>,
    code === 'UNAUTHENTICATED' && <Link key="login" href="/login" className="btn-quiet">Log in</Link>,
    code === 'OTHER_RESTAURANT_IN_CART' && onReplaceCart && (
      <button key="replace" type="button" onClick={onReplaceCart} disabled={replacing} aria-busy={replacing} className="btn-quiet">
        {replacing ? 'Replacing cart…' : 'Start fresh with this restaurant'}
      </button>
    ),
    onClose && <button key="close" type="button" onClick={onClose} className="link-btn">Close</button>,
  ].filter(Boolean);

  return (
    <div role="alert" className="notice">
      <b>{CODE_LABELS[code] ?? code}</b>
      <p>{message}</p>
      {actions.length > 0 && <div>{actions}</div>}
    </div>
  );
}
