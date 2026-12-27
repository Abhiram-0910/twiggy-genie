'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { Frame } from '@/components/frame/Frame';
import { Button } from '@/components/parts/Button';
import { Field } from '@/components/parts/Field';
import { timedFetch } from '@/components/lib/timed-fetch';
import { clearGuestToken } from '@/components/lib/auth-client';

type Client = { name: string; host: string; metadataHost?: string; local: boolean; query: string };

export function AssistantPrompt({ client, consent, signup }: { client: Client | null; consent?: boolean; signup?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const label = consent ? 'Connect an assistant' : signup ? 'Sign up to connect' : 'Log in to connect';
  useEffect(() => {
    if (consent && client) clearGuestToken();
  }, [client, consent]);

  async function send(path: string, body: Record<string, unknown>) {
    if (busy || !client) return;
    setBusy(true);
    setProblem('');
    const result = await timedFetch(`/api/auth/${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ ...body, oauth_query: client.query }),
    }).catch(() => null);
    const response = result && 'response' in result ? result.response : null;
    const answer = await response?.json().catch(() => null) as { url?: unknown } | null | undefined;
    if (response?.ok && typeof answer?.url === 'string') {
      const next = new URL(answer.url, window.location.href);
      if (next.origin !== window.location.origin || next.pathname !== '/assistant-consent') clearGuestToken();
      window.location.assign(answer.url);
      return;
    }
    setProblem(response?.status === 429 ? 'Too many attempts. Wait a minute and try again.'
      : consent ? 'This request could not be completed. Start the connection again from your assistant.'
        : 'Sign-in did not finish. Check your account details or start the connection again from your assistant.');
    setBusy(false);
  }

  function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void send(signup ? 'sign-up/email' : 'sign-in/email', {
      email: form.get('email'), password: form.get('password'), ...(signup && { name: form.get('name') }),
    });
  }

  return (
    <Frame label={label} stage={(
      <section className="view page">
        <h1 className="big">{label}</h1>
        {client && <p className="lead">A program that calls itself <bdi>{client.name}</bdi> wants to connect to Twiggy.</p>}
      </section>
    )} sheet={(
      <section className="part">
        {!client ? <>
          <h2>Start the connection again</h2>
          <p className="soft">Open your assistant and connect to Twiggy again to get a new sign-in request.</p>
          <Link className="btn" href="/assistants">Assistant setup</Link>
        </> : consent ? <>
          <h2>Allow this connection?</h2>
          <p>You’ll return to <strong><bdi>{client.host}</bdi></strong>.</p>
          {client.metadataHost && <p>Client details came from <bdi>{client.metadataHost}</bdi>.</p>}
          {client.local && <p className="soft">This address is on your device. Continue only if you started the program yourself.</p>}
          <p>The assistant can search, read and change your cart, show your bill, and place an order after you say yes. It can track or cancel your orders.</p>
          <p>It can’t access your email address or password, or delete your account.</p>
          <div className="foot">
            <Button busy={busy} className="firm wide" onClick={() => void send('oauth2/consent', { accept: true })}>Allow</Button>
            <Button disabled={busy} className="wide" onClick={() => void send('oauth2/consent', { accept: false })}>Cancel</Button>
          </div>
        </> : (
          <form onSubmit={signIn}>
            <h2>{signup ? 'Create your Twiggy account' : 'Your Twiggy account'}</h2>
            {signup && <Field id="name" name="name" label="Your name" autoComplete="name" required minLength={2} maxLength={80} />}
            <Field id="email" name="email" label="Email" type="email" autoComplete="email" maxLength={200} required />
            <Field id="password" name="password" label="Password" type="password" minLength={signup ? 8 : 1} maxLength={128} autoComplete={signup ? 'new-password' : 'current-password'} required />
            <div className="foot">
              <Button type="submit" busy={busy} className="firm wide">{signup ? 'Create my account' : 'Log in'}</Button>
              <Link className="btn wide" href={`/assistant-sign-in?${client.query}${signup ? '' : '&signup=1'}`}>
                {signup ? 'I have an account' : 'I am new here'}
              </Link>
            </div>
          </form>
        )}
        {problem && <p className="f-problem" role="alert">{problem}</p>}
      </section>
    )} />
  );
}
