import type { CSSProperties, ReactNode } from 'react';
import type { Receipt } from '@/contract';
import { CHECK_NAMES, shortCheck } from './lib/rule-words';

export function BillChecks({ receipt }: { receipt: Receipt }) {
  return (
    <ul className="checks">
      {receipt.checks.map((check, i) => (
        <li key={check.rule} className={check.passed ? '' : 'failed'} style={{ '--i': i } as CSSProperties}>
          <svg viewBox="0 0 26 26" role="img" aria-label={check.passed ? 'Passed' : 'Not passed'}>
            <path d={check.passed ? 'M4 14l6 6L22 5' : 'M5 5l16 16M21 5L5 21'} />
          </svg>
          <b className="font-medium">{CHECK_NAMES[check.rule]}</b>
          <span>{shortCheck(check, receipt)}</span>
        </li>
      ))}
    </ul>
  );
}

/** Everything behind the short words above: the sentence of the server, its data, and how the arrival was measured. */
export function BillProofs({ receipt, children }: { receipt: Receipt; children?: ReactNode }) {
  const { checks, delivery, restaurant } = receipt;
  const passed = checks.filter((check) => check.passed).length;
  return (
    <details className="fold mt-2">
      <summary>{passed} of {checks.length} checks passed</summary>
      <div className="text-[15px] leading-snug">
        <ul>
          {checks.map(({ rule, says, based_on }) => (
            <li key={rule}>
              <b>{CHECK_NAMES[rule]}:</b> {says}
              <span className="block">Data behind this check: {based_on}</span>
            </li>
          ))}
          <li>
            <b>Measured to:</b> {delivery.measured_to === 'address' && delivery.address ? delivery.address : 'City middle'}
          </li>
          <li><b>Kitchen:</b> {restaurant.cuisine}, open {restaurant.open_hours}</li>
        </ul>
        {children}
      </div>
    </details>
  );
}
