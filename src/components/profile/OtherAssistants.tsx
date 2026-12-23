'use client';

import { useState } from 'react';
import { createApiToken, revokeApiTokens } from '@/components/lib/api';
import { refusalWords } from '@/components/lib/refusal-words';
import { dayAndTime, many } from '@/components/lib/words';
import { Button } from '@/components/parts/Button';

/** The address and the key for another assistant. The key is shown once, because the server keeps only its hash. */
export function OtherAssistants({ isGuest }: { isGuest: boolean }) {
  const address = `${window.location.origin}/mcp`;
  const [key, setKey] = useState<{ token: string; expires_at: string } | null>(null);
  const [says, setSays] = useState<string | null>(null);
  const [busy, setBusy] = useState<'make' | 'end' | null>(null);
  const copy = (text: string, what: string) => void navigator.clipboard.writeText(text).then(() => setSays(`${what} copied`), () => setSays('The browser did not let me copy. Mark it and copy it by hand.'));

  async function make() {
    setBusy('make');
    const res = await createApiToken();
    setBusy(null);
    setKey(res.ok ? res : null);
    setSays(res.ok ? null : refusalWords(res.refusal));
  }
  async function end() {
    setBusy('end');
    const res = await revokeApiTokens();
    setBusy(null);
    if (res.ok) setKey(null);
    setSays(res.ok ? `${many(res.revoked, 'key')} ended. An assistant that used one has no way in any more.` : refusalWords(res.refusal));
  }
  return (
    <div className="block">
      <p className="q">Order from another assistant</p>
      <p className="lead">Any assistant that speaks MCP can order with your rules. Give it this address and your key.</p>
      <div className="code"><code>{address}</code><Button onClick={() => copy(address, 'Address')}>Copy</Button></div>
      {isGuest ? <p className="soft">A key belongs to an account. Sign up and you can make one.</p> : (
        <>
          {key && (
            <>
              <div className="code"><code>{key.token}</code><Button onClick={() => copy(key.token, 'Key')}>Copy</Button></div>
              <p className="soft">I show this key only now. It works until {dayAndTime(key.expires_at)}.</p>
            </>
          )}
          <div className="actions"><Button busy={busy === 'make'} onClick={() => void make()}>{key ? 'Make another key' : 'Make a key'}</Button><Button busy={busy === 'end'} onClick={() => void end()}>End all keys</Button></div>
        </>
      )}
      {says && <p role="status">{says}</p>}
    </div>
  );
}
