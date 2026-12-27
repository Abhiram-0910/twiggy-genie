'use client';

import { useSyncExternalStore } from 'react';
import { CopyButton } from './CopyButton';

const noopSubscribe = () => () => {};

function useLiveOrigin(fallback: string) {
  return useSyncExternalStore(noopSubscribe, () => window.location.origin, () => fallback);
}

/** Replaces the default docs origin in code/text with the origin the visitor currently has open. */
export function DocsOriginText({ text, fallback }: { text: string; fallback: string }) {
  const origin = useLiveOrigin(fallback);
  return <>{text.replaceAll(fallback, origin)}</>;
}

/** Code block whose displayed text and Copy button both use the origin the visitor has open. */
export function DocsOriginCode({
  label,
  code,
  fallback,
}: {
  label?: string;
  code: string;
  fallback: string;
}) {
  const origin = useLiveOrigin(fallback);
  const resolved = code.replaceAll(fallback, origin);
  return (
    <div className="docs-code">
      <div className="docs-code-head">
        <span className="soft">{label ?? 'Code'}</span>
        <CopyButton text={resolved} what={label ?? 'code'} />
      </div>
      <pre className="site-pre" tabIndex={0}><code>{resolved}</code></pre>
    </div>
  );
}

/** Copy-as-Markdown button that resolves example URLs to the open browser origin. */
export function DocsMarkdownCopy({
  markdown,
  title,
  fallback,
  label = 'Copy Markdown',
}: {
  markdown: string;
  title: string;
  fallback: string;
  label?: string;
}) {
  const origin = useLiveOrigin(fallback);
  const resolved = markdown.replaceAll(fallback, origin);
  return <CopyButton text={resolved} label={label} what={`${title} as Markdown`} />;
}
