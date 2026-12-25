import type { Metadata } from 'next';
import { DocsShell } from '@/components/site/DocsShell';
import { findDoc, getDocNav } from '@/content/site/docs';

export const metadata: Metadata = {
  title: 'Docs — Quickstart',
  description: 'Twiggy Genie developer documentation: quickstart, tokens, MCP client guides, 9 tool contracts, errors, limits, and evals.',
};

export default function DocsIndexPage() {
  const found = findDoc([]);
  const nav = getDocNav();
  return <DocsShell doc={found!.doc} nav={nav} prev={found!.prev} next={found!.next} />;
}
