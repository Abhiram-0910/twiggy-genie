import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { AssistantPrompt } from '@/components/assistant-auth/AssistantPrompt';
import { auth } from '@/server/auth';
import { assistantPrompt } from '@/server/auth-assistant-pages';
import { loadProfile } from '@/server/users';
import { AssistantRules } from './AssistantRules';

export const metadata: Metadata = { title: 'Allow assistant access', robots: { index: false, follow: false }, referrer: 'no-referrer' };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function Page({ searchParams }: Props) {
  const session = await auth.api.getSession({ headers: await headers() });
  const client = session && await assistantPrompt(await searchParams);
  if (session && client && !await loadProfile(session.user.id)) return <AssistantRules />;
  return <AssistantPrompt client={client} consent />;
}
