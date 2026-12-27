import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { AssistantPrompt } from '@/components/assistant-auth/AssistantPrompt';
import { auth } from '@/server/auth';
import { assistantPrompt } from '@/server/auth-assistant-pages';

export const metadata: Metadata = { title: 'Allow assistant access', robots: { index: false, follow: false }, referrer: 'no-referrer' };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function Page({ searchParams }: Props) {
  const session = await auth.api.getSession({ headers: await headers() });
  return <AssistantPrompt client={session && await assistantPrompt(await searchParams)} consent />;
}
