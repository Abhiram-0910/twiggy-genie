import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { DocsShell } from '@/components/site/DocsShell';
import { findDoc, getDocNav, getDocs } from '@/content/site/docs';

export function generateStaticParams() {
  return getDocs()
    .filter((d) => d.slug !== 'quickstart')
    .map((d) => ({ slug: d.slug.split('/') }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string[] }> }): Promise<Metadata> {
  const { slug } = await params;
  const found = findDoc(slug);
  if (!found) return { title: 'Doc not found' };
  return {
    title: `${found.doc.title} — Docs`,
    description: found.doc.description,
  };
}

export default async function DocSlugPage({ params }: { params: Promise<{ slug: string[] }> }) {
  const { slug } = await params;
  const found = findDoc(slug);
  if (!found) notFound();
  const nav = getDocNav();
  return <DocsShell doc={found.doc} nav={nav} prev={found.prev} next={found.next} />;
}
