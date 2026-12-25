'use client';

import { useEffect, useState } from 'react';
import { useWords } from '@/components/lib/use-language';

const SLOW_WAIT_MS = 3_000;

/** Shows a quiet loading bar first (or nothing when `quiet`), then a short sentence after 3 seconds so nobody thinks the page froze. */
export function Wait({ label, slowText, quiet = false }: { label: string; slowText?: string; quiet?: boolean }) {
  const t = useWords();
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), SLOW_WAIT_MS);
    return () => clearTimeout(timer);
  }, []);
  if (quiet && !slow) return null;
  return (
    <p className={`wait ${slow ? 'slow' : ''}`} role="status">
      {slow ? (slowText ?? t('{label}, still working.', { label })) : label}
    </p>
  );
}
