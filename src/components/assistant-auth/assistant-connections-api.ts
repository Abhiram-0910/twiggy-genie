import { timedFetch } from '@/components/lib/timed-fetch';

type Connection = { id: string; name: string; added_at: string | null };

export async function assistantConnections(): Promise<Connection[] | null> {
  const outcome = await timedFetch('/api/assistant-connections');
  if (!('response' in outcome) || !outcome.response.ok) return null;
  const result = await outcome.response.json() as { assistants: Connection[] };
  return result.assistants;
}

export async function disconnectAssistant(id: string) {
  const outcome = await timedFetch(`/api/assistant-connections/${encodeURIComponent(id)}`, { method: 'DELETE' });
  return 'response' in outcome && outcome.response.ok;
}
