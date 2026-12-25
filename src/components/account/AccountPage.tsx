'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import { useTheDesk } from '@/components/frame/DeskProvider';
import { Frame } from '@/components/frame/Frame';
import { ruleRows } from '@/components/lib/rule-rows';
import { Button } from '@/components/parts/Button';
import { Field } from '@/components/parts/Field';
import { Genie } from '@/components/parts/Genie';
import { Tick } from '@/components/parts/Icon';
import { LanguagePick } from '@/components/parts/LanguagePick';
import { enterAccount } from './enter-account';

type AccountPageProps = { isNew: boolean; minPassword: number };

/** Log in and sign up are the same page with one field more. */
export function AccountPage({ isNew, minPassword }: AccountPageProps) {
  const { identity, account, answers, limits } = useTheDesk();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [made, setMade] = useState(false);
  const guest = identity.kind === 'guest' ? account.profile : null;
  const kept = guest ? ruleRows({ profile: guest, asked: null, fromGenie: null, typed: '', askAgainAbove: limits.askAgainAbove }).filter(({ on }) => on) : [];

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setProblem(null);
    if (isNew) answers.takeAlong(); // before the account is there, because the page is built anew for it at once
    const res = await enterAccount({ email: email.trim(), password, ...(isNew && { name: name.trim() }) }, guest, made);
    if (res.wrong) {
      setProblem(res.wrong);
      setMade(res.made);
      setBusy(false);
    } else router.push(isNew ? '/profile' : '/order');
  }
  return (
    <Frame
      label={isNew ? 'Sign up' : 'Log in'}
      stage={(
        <section className="view page">
          <h1 className="big">{isNew ? 'Tell me once' : 'Welcome back'}</h1>
          <p className="lead">{isNew ? 'Your city, your diet and what you never eat stay with you, on every device and in other assistants.' : 'Your rules, your usual dishes and your orders are waiting.'}</p>
          {isNew && kept.length > 0 && (
            <div><p className="q">This comes with you</p><ul className="steps">{kept.map(({ id, name: rule, value }) => <li key={id}><Tick /><span>{rule}: {value}</span></li>)}</ul></div>
          )}
          <Genie className="after" happy />
        </section>
      )}
      sheet={identity.kind === 'user' ? (
        <div className="part"><h2>You are logged in</h2><p className="soft">As {identity.email}</p><div className="foot"><Link className="btn firm wide" href="/order">Order something</Link><Link className="btn wide" href="/profile">Your rules</Link></div></div>
      ) : (
        <form className="part" onSubmit={(event) => void submit(event)}>
          <h2>{isNew ? 'Sign up' : 'Log in'}</h2>
          <div className="scroll">
            {isNew && <Field id="name" label="Your name" autoComplete="name" required minLength={2} maxLength={80} value={name} onChange={(event) => setName(event.target.value)} />}
            <Field id="email" label="Email" type="email" inputMode="email" autoComplete="email" required maxLength={200} value={email} onChange={(event) => setEmail(event.target.value)} />
            <Field
              id="password" label="Password" type="password" autoComplete={isNew ? 'new-password' : 'current-password'} required minLength={isNew ? minPassword : 1} maxLength={128}
              help={isNew ? `At least ${minPassword} characters` : undefined} problem={problem} value={password} onChange={(event) => setPassword(event.target.value)}
            />
            {isNew && <LanguagePick label="Which language should Genie answer in?" value={answers.language} onChange={(next) => void answers.choose(next)} />}
          </div>
          <div className="foot">
            <Button type="submit" className="firm wide" busy={busy}>{made ? 'Take my rules along' : isNew ? 'Create my account' : 'Log in'}</Button>
            <Link className="btn wide" href={isNew ? '/login' : '/signup'}>{isNew ? 'I have an account' : 'I am new here'}</Link>
          </div>
        </form>
      )}
    />
  );
}
