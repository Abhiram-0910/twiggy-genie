'use client';

import Link from 'next/link';
import { useCallback, useState } from 'react';
import { type ApiKey, createApiToken, endApiKey, fetchApiKeys, revokeApiTokens } from '@/components/lib/api';
import { refusalWords } from '@/components/lib/refusal-words';
import { useFirstLoad } from '@/components/lib/use-first-load';
import { useWords } from '@/components/lib/use-language';
import { dayAndTime } from '@/components/lib/words';
import { Button } from '@/components/parts/Button';
import { AssistantConnections } from '@/components/assistant-auth/AssistantConnections';

/** The address and the key for another assistant. The key is shown once, because the server keeps only its hash. */
export function OtherAssistants({ isGuest }: { isGuest: boolean }) {
  const t = useWords();
  const address = `${window.location.origin}/mcp`;
  const [key, setKey] = useState<{ token: string; expires_at: string } | null>(null);
  const [says, setSays] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [keys, setKeys] = useState<ApiKey[] | null>(null);
  const load = useCallback(async () => {
    const res = await fetchApiKeys();
    if (res.ok) setKeys(res.keys);
    else setSays(refusalWords(res.refusal, t));
  }, [t]);
  useFirstLoad(!isGuest, load);
  const copy = (text: string, done: 'Address copied' | 'Key copied') => void navigator.clipboard.writeText(text).then(() => setSays(t(done)), () => setSays(t('The browser did not let me copy. Mark it and copy it by hand.')));

  async function make() {
    setBusy('make');
    const res = await createApiToken();
    setBusy(null);
    setKey(res.ok ? res : null);
    setSays(res.ok ? null : refusalWords(res.refusal, t));
    if (res.ok) void load();
  }
  async function endOne(id: string) {
    setBusy(id);
    const res = await endApiKey(id);
    setBusy(null);
    setKey(null); // the page does not know which of them the shown one was
    setSays(res.ok ? t('That key has ended. An assistant that used it has no way in any more.') : refusalWords(res.refusal, t));
    void load();
  }
  async function end() {
    setBusy('end');
    const res = await revokeApiTokens();
    setBusy(null);
    if (res.ok) { setKey(null); setKeys([]); }
    setSays(res.ok ? t.count(res.revoked, '{count} key ended. An assistant that used one has no way in any more.', '{count} keys ended. An assistant that used one has no way in any more.') : refusalWords(res.refusal, t));
  }
  return (
    <div className="block">
      <p className="q">{t('Order from another assistant')}</p>
      <p className="lead">{t('Use this address to connect an assistant with your Twiggy rules. If it asks for an API key, you can make one here.')}</p>
      <div className="code"><code>{address}</code><Button onClick={() => copy(address, 'Address copied')}>{t('Copy')}</Button></div>
      <div className="actions"><Link className="btn firm" href="/assistants">{t('Connect an assistant')}</Link></div>
      <p className="soft">{t('In Claude, paste this address, sign in, and allow. Keys below are for terminal tools and editors.')}</p>
      {isGuest ? <p className="soft">{t('A key belongs to an account. Sign up and you can make one.')}</p> : (
        <>
          <AssistantConnections noKeyMessage={keys?.length === 0 && !key && <p className="soft">
            {t('No key yet, so no other assistant can order for you.')}
          </p>} />
          {key && (
            <>
              <div className="code"><code>{key.token}</code><Button onClick={() => copy(key.token, 'Key copied')}>{t('Copy')}</Button></div>
              <p className="soft">{t('I show this key only now. It works until {time}.', { time: dayAndTime(key.expires_at, t) })}</p>
            </>
          )}
          {keys && keys.length > 0 && (
            <ul className="keys" aria-label={t('Your keys')}>
              {keys.map(({ id, made_at, expires_at }) => (
                <li key={id}><p>{t('Made {time}', { time: dayAndTime(made_at, t) })}<small>{t('Valid until {time}', { time: dayAndTime(expires_at, t) })}</small></p><Button busy={busy === id} onClick={() => void endOne(id)}>{t('End this key')}</Button></li>
              ))}
            </ul>
          )}
          <div className="actions"><Button busy={busy === 'make'} onClick={() => void make()}>{t(key ? 'Make another key' : 'Make a key')}</Button>{keys && keys.length > 1 && <Button busy={busy === 'end'} onClick={() => void end()}>{t('End all keys')}</Button>}</div>
        </>
      )}
      {says && <p role="status">{says}</p>}
    </div>
  );
}
