'use client';

import { useState } from 'react';
import type { OrderDesk } from './lib/use-order-desk';

/** The link of a group order, for the host. Who eats what stands on the bill itself. */
export function GroupTools({ desk }: { desk: OrderDesk }) {
  const [copied, setCopied] = useState(false);
  const { hostGroup, groupLinkToken, groupBusy } = desk;

  if (!hostGroup) {
    return (
      <button type="button" disabled={groupBusy} aria-busy={groupBusy} onClick={() => void desk.startGroup()} className="link-btn w-fit">
        {groupBusy ? 'Opening group link…' : 'Start group order'}
      </button>
    );
  }

  const url = groupLinkToken ? `${window.location.origin}/group#${groupLinkToken}` : null;
  const until = new Date(hostGroup.expires_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

  async function copy() {
    try {
      await navigator.clipboard.writeText(url!);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Without permission the field stays there to copy from.
    }
  }

  return (
    <div className="grid gap-2">
      {url ? (
        <div>
          <label htmlFor="group-link">Share this link with friends. It is open until {until}.</label>
          <div className="mt-1 flex gap-2">
            <input id="group-link" type="text" readOnly value={url} onFocus={(e) => e.currentTarget.select()} className="field-input text-sm" />
            <button type="button" onClick={() => void copy()} className="btn-quiet shrink-0">{copied ? 'Copied' : 'Copy'}</button>
          </div>
        </div>
      ) : (
        <p>The group is open until {until}. Its link was shown when it was made. A new link replaces it, and your friends stay in the group.</p>
      )}
      <div className="flex gap-4">
        <button type="button" disabled={groupBusy} onClick={() => void desk.startGroup()} className="link-btn">New link</button>
        <button type="button" disabled={groupBusy} onClick={() => void desk.endGroup()} className="link-btn text-[var(--color-error)]">End group</button>
      </div>
    </div>
  );
}
