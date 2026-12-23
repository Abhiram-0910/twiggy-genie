import { notFound, redirect } from 'next/navigation';

/** Links from before the one-page order still work. */
const MOVED = ['chat', 'order'];

export default async function Rest({ params }: { params: Promise<{ rest: string[] }> }) {
  const { rest } = await params;
  if (rest.length === 1 && MOVED.includes(rest[0]!)) redirect('/');
  notFound();
}
