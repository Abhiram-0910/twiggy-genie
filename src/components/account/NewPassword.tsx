'use client';

import Link from 'next/link';
import { type FormEvent, useEffect, useState } from 'react';
import { Frame } from '@/components/frame/Frame';
import { authClient } from '@/components/lib/auth-client';
import { timedFetch } from '@/components/lib/timed-fetch';
import { useWords } from '@/components/lib/use-language';
import { Button } from '@/components/parts/Button';
import { Field } from '@/components/parts/Field';
import { Genie } from '@/components/parts/Genie';
import type { Sentence } from '@/components/words';
import { NO_NETWORK } from './enter-account';

/** Asks for the link. The answer is one and the same, whether the address has an account or not. */
export function ForgotPage() {
  const t = useWords();
  const [email, setEmail] = useState('');
  const [problem, setProblem] = useState<Sentence | null>(null);
  const [busy, setBusy] = useState(false);
  const [asked, setAsked] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setProblem(null);
    const res = await timedFetch('/api/auth/request-password-reset', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: email.trim() }) });
    setBusy(false);
    if ('response' in res && res.response.ok) setAsked(true);
    else setProblem('response' in res ? 'That did not work. Check your email.' : NO_NETWORK);
  }
  return (
    <Frame
      label={t('New password')}
      stage={<Stage title="It happens" lead="A link in a mail lets you set a new password. Your rules and orders stay as they are." />}
      sheet={asked ? (
        <div className="part" role="status">
          <h2>{t('Look into your mail')}</h2>
          <p>{t('If this address has an account, a link is on its way. It works once, for 30 minutes.')}</p>
          <p className="soft">{t('Nothing there after a few minutes? Look into the spam folder too. For one address I send at most three mails an hour.')}</p>
          <div className="foot"><Link className="btn firm wide" href="/login">{t('Back to log in')}</Link></div>
        </div>
      ) : (
        <form className="part" onSubmit={(event) => void submit(event)}>
          <h2>{t('Forgot your password?')}</h2>
          <div className="scroll">
            <Field id="email" label={t('Email')} type="email" inputMode="email" autoComplete="email" required maxLength={200} problem={problem && t(problem)} value={email} onChange={(event) => setEmail(event.target.value)} />
          </div>
          <div className="foot"><Button type="submit" className="firm wide" busy={busy}>{t('Send me a link')}</Button><Link className="btn wide" href="/login">{t('Back to log in')}</Link></div>
        </form>
      )}
    />
  );
}

/** The page is built anew when it finds out who uses this browser. What came with the link must outlive that, and is kept in memory only. */
let link: { token: string; step: 'open' | 'done' | 'old' } | null = null;

/** The page behind the link of the mail. `null`: not read yet. */
export function ResetPage({ minPassword }: { minPassword: number }) {
  const t = useWords();
  const [token, setToken] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [problem, setProblem] = useState<Sentence | null>(null);
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState<'open' | 'done' | 'old'>('open');
  const end = (how: 'done' | 'old') => { link = { token: '', step: how }; setStep(how); };

  useEffect(() => {
    // Out of the address at once, so that it stands neither in the history nor in a picture of the screen.
    const found = new URLSearchParams(window.location.hash.slice(1)).get('token');
    if (found) {
      link = { token: found, step: 'open' };
      window.history.replaceState(null, '', window.location.pathname);
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the server never sees what stands behind the #
    setToken(link?.token ?? '');
    setStep(link?.step ?? 'old');
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!token) return;
    setBusy(true);
    setProblem(null);
    try {
      const { error } = await authClient.resetPassword({ newPassword: password, token });
      if (!error) end('done');
      else if (error.code === 'INVALID_TOKEN' || error.status === 404) end('old');
      else setProblem(error.status === 429 ? 'That were many tries. Wait a minute, then try again.' : 'That did not work. Try to log in with the new password before you ask for another link.');
    } catch {
      setProblem('I got no answer. Try to log in with the new password before you ask for another link.');
    }
    setBusy(false);
  }
  const now = step;
  return (
    <Frame
      label={t('New password')}
      stage={<Stage title="A fresh start" lead="After this you are logged out everywhere, and all your keys for other assistants end." />}
      sheet={now === 'old' ? (
        <div className="part" role="status">
          <h2>{t('This link no longer works')}</h2>
          <p>{t('A link works once, for 30 minutes. Ask for a new one.')}</p>
          <div className="foot"><Link className="btn firm wide" href="/forgot">{t('Send me a new link')}</Link><Link className="btn wide" href="/login">{t('Back to log in')}</Link></div>
        </div>
      ) : now === 'done' ? (
        <div className="part" role="status">
          <h2>{t('Your new password is set')}</h2>
          <p>{t('You are logged out everywhere. All your keys for other assistants have ended, so make new ones in your profile.')}</p>
          <div className="foot"><Link className="btn firm wide" href="/login">{t('Log in')}</Link></div>
        </div>
      ) : (
        <form className="part" onSubmit={(event) => void submit(event)}>
          <h2>{t('Set a new password')}</h2>
          <div className="scroll">
            <Field
              id="password" label={t('New password')} type="password" autoComplete="new-password" required minLength={minPassword} maxLength={128}
              help={t('At least {count} characters', { count: minPassword })} problem={problem && t(problem)} value={password} onChange={(event) => setPassword(event.target.value)}
            />
          </div>
          <div className="foot"><Button type="submit" className="firm wide" busy={busy || token === null}>{t('Save the new password')}</Button></div>
        </form>
      )}
    />
  );
}

function Stage({ title, lead }: { title: Sentence; lead: Sentence }) {
  const t = useWords();
  return <section className="view page"><h1 className="big">{t(title)}</h1><p className="lead">{t(lead)}</p><Genie className="after" happy /></section>;
}
