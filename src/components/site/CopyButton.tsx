'use client';

import { useState } from 'react';

type Props = { text: string; label?: string; what?: string; className?: string };

export function CopyButton({ text, label = 'Copy', what = 'Text', className = '' }: Props) {
  const [status, setStatus] = useState<string | null>(null);

  async function onCopy() {
    try {
      await navigator.clipboard.writeText(text);
      setStatus('Copied');
      setTimeout(() => setStatus((cur) => (cur === 'Copied' ? null : cur)), 2000);
    } catch {
      setStatus('Copy blocked — select and copy');
    }
  }

  return (
    <button
      type="button"
      className={`btn ${className}`}
      aria-label={`${label} ${what}`}
      onClick={() => void onCopy()}
    >
      <span className="lbl">{status === 'Copied' ? 'Copied' : label}</span>
    </button>
  );
}
