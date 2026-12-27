'use client';

import { useCallback, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { Button } from '@/components/parts/Button';
import { useFirstLoad } from '@/components/lib/use-first-load';
import { assistantConnections, disconnectAssistant } from './assistant-connections-api';

export function AssistantConnections({ noKeyMessage }: { noKeyMessage: ReactNode }) {
  const [connections, setConnections] = useState<Awaited<ReturnType<typeof assistantConnections>>>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [status, setStatus] = useState('');
  const load = useCallback(async () => {
    const next = await assistantConnections().catch(() => null);
    setConnections(next);
    if (!next) setStatus('Assistant connections could not be loaded.');
  }, []);
  useFirstLoad(true, load);

  async function end(id: string) {
    setBusy(id);
    const ended = await disconnectAssistant(id).catch(() => false);
    setStatus(ended ? 'Assistant disconnected.' : 'The connection could not be ended. Try again.');
    await load();
    setBusy(null);
  }

  return (
    <div>
      <p className="q">Connected assistants</p>
      <p className="soft"><Link href="/assistants">Connect an assistant</Link> by signing in to Twiggy.</p>
      {connections?.length === 0 && <p className="soft">No assistant has signed in yet.</p>}
      {connections && connections.length > 0 && <ul className="keys" aria-label="Connected assistants">
        {connections.map(({ id, name }) => (
          <li key={id}><p>Calls itself <bdi>{name}</bdi></p>
            <Button busy={busy === id} disabled={busy !== null} aria-label={`Disconnect ${name}`} onClick={() => void end(id)}>Disconnect</Button>
          </li>
        ))}
      </ul>}
      {!connections?.length && noKeyMessage}
      {status && <p role="status">{status}</p>}
    </div>
  );
}
