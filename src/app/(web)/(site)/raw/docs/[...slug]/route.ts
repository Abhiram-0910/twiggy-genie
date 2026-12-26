import { findDoc, getDocs } from '@/content/site/docs';
import { docToMarkdown } from '@/content/site/docs-markdown';

export function generateStaticParams() {
  return getDocs().map((doc) => {
    const parts = doc.slug.split('/');
    parts[parts.length - 1] = `${parts[parts.length - 1]}.md`;
    return { slug: parts };
  });
}

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string[] }> }) {
  const { slug } = await params;
  const normalized = [...slug];
  const last = normalized[normalized.length - 1];
  if (!last?.endsWith('.md')) {
    return new Response('Not found', { status: 404 });
  }
  normalized[normalized.length - 1] = last.slice(0, -3);
  const found = findDoc(normalized);
  if (!found) {
    return new Response('Not found', { status: 404 });
  }
  return new Response(docToMarkdown(found.doc), {
    headers: { 'content-type': 'text/markdown; charset=utf-8' },
  });
}
