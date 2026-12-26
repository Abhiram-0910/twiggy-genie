import { DEFAULT_DOCS_ORIGIN, findDoc } from '@/content/site/docs';
import { docToMarkdown } from '@/content/site/docs-markdown';

export const dynamic = 'force-dynamic';

function originFromRequest(request: Request): string {
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host');
  if (host) {
    const proto = request.headers.get('x-forwarded-proto') ?? (host.startsWith('localhost') || host.startsWith('127.0.0.1') ? 'http' : 'https');
    return `${proto}://${host}`;
  }
  try {
    return new URL(request.url).origin || DEFAULT_DOCS_ORIGIN;
  } catch {
    return DEFAULT_DOCS_ORIGIN;
  }
}

export async function GET(request: Request, { params }: { params: Promise<{ slug: string[] }> }) {
  const { slug } = await params;
  const normalized = [...slug];
  const last = normalized[normalized.length - 1];
  if (!last?.endsWith('.md')) {
    return new Response('Not found', { status: 404 });
  }
  normalized[normalized.length - 1] = last.slice(0, -3);
  const found = findDoc(normalized, originFromRequest(request));
  if (!found) {
    return new Response('Not found', { status: 404 });
  }
  return new Response(docToMarkdown(found.doc), {
    headers: { 'content-type': 'text/markdown; charset=utf-8' },
  });
}
