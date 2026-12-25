'use client';

import { useState } from 'react';

export function CopyButton({
  text,
  label = 'Copy',
  what = 'text',
}: {
  text: string;
  label?: string;
  what?: string;
}) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'error'>('idle');

  async function onCopy() {
    try {
      await navigator.clipboard.writeText(text);
      setStatus('copied');
      window.setTimeout(() => setStatus('idle'), 2000);
    } catch {
      setStatus('error');
    }
  }

  return (
    <span className="copy-wrap">
      <button
        type="button"
        className="btn"
        aria-label={`Copy ${what}`}
        onClick={() => void onCopy()}
      >
        {status === 'copied' ? 'Copied' : status === 'error' ? 'Select & copy' : label}
      </button>
      <span className="vh" role="status" aria-live="polite">
        {status === 'copied' ? `Copied ${what}` : status === 'error' ? `Clipboard blocked; select and copy ${what} manually.` : ''}
      </span>
    </span>
  );
}
