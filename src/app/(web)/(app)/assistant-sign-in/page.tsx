import type { Metadata } from 'next';
import { AssistantPrompt } from '@/components/assistant-auth/AssistantPrompt';
import { assistantPrompt } from '@/server/auth-assistant-pages';

export const metadata: Metadata = { title: 'Connect an assistant', robots: { index: false, follow: false }, referrer: 'no-referrer' };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function Page({ searchParams }: Props) {
  const { signup, ...query } = await searchParams;
  return <AssistantPrompt client={await assistantPrompt(query)} signup={signup === '1'} />;
}
