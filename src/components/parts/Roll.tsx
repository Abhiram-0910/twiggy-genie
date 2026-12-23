const DIGITS = [...'0123456789'];

/** A number whose digits roll to their new value. Keys count from the right, so the units stay the units. */
export function Roll({ children, big = false }: { children: string; big?: boolean }) {
  return (
    <b className={`roll ${big ? 'big' : ''}`}>
      <span className="vh">{children}</span>
      {[...children].map((sign, i) => (
        <span key={children.length - i} aria-hidden="true">
          {/\d/.test(sign) ? <i style={{ translate: `0 ${Number(sign) * -10}%` }}>{DIGITS.map((digit) => <em key={digit}>{digit}</em>)}</i> : sign}
        </span>
      ))}
    </b>
  );
}
