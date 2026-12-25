'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useTheDesk } from '@/components/frame/DeskProvider';
import { Frame } from '@/components/frame/Frame';
import { useGate } from '@/components/frame/use-gate';
import { authClient, clearGuestToken, markSignedOut } from '@/components/lib/auth-client';
import { forgetLanguage } from '@/components/lib/use-language';
import { refusalWords } from '@/components/lib/refusal-words';
import { useChoices } from '@/components/lib/use-choices';
import { clockTime, rupees } from '@/components/lib/words';
import { LoginEnded, Notice } from '@/components/order/Notices';
import { Button } from '@/components/parts/Button';
import { Field } from '@/components/parts/Field';
import { Icon } from '@/components/parts/Icon';
import { LanguagePick } from '@/components/parts/LanguagePick';
import { RulePicker } from '@/components/parts/RulePicker';
import { Wait } from '@/components/parts/Wait';
import type { City } from '@/contract';
import { OtherAssistants } from './OtherAssistants';
import { useProfileForm } from './use-profile-form';

function Leave() {
  const { identity } = useTheDesk();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [stuck, setStuck] = useState(false);
  const isGuest = identity.kind === 'guest';
  async function leave() {
    setBusy(true);
    const failed = !isGuest && await authClient.signOut().then(({ error }) => error !== null, () => true);
    setStuck(failed);
    setBusy(false);
    if (failed) return;
    if (identity.sessionId) markSignedOut(identity.sessionId);
    clearGuestToken();
    forgetLanguage();
    router.push('/order');
  }
  return (
    <div className="block">
      <p className="q">{isGuest ? 'You are a guest' : `Logged in as ${identity.email}`}</p>
      <p className="lead">{isGuest ? 'Your rules live in this browser only. Sign up and they stay with you.' : 'Your orders and rules stay with your account.'}</p>
      <div className="actions">
        {isGuest && <Link className="btn firm" href="/signup">Sign up</Link>}
        {isGuest && <Link className="btn" href="/login">Log in</Link>}
        <Button busy={busy} onClick={() => void leave()}>{isGuest ? 'Forget me here' : 'Log out'}</Button>
      </div>
      {stuck && <p className="f-problem" role="alert">You are still logged in. I could not reach the server, please try again.</p>}
    </div>
  );
}

function Form() {
  const desk = useTheDesk();
  const { account, answers, identity, limits } = desk;
  const form = useProfileForm(account.profile, desk);
  const { facts, failed, retry } = useChoices();
  return (
    <Frame
      label="Where and how much" long
      stage={(
        <section className="view page">
          <h1 className="big">What you eat</h1>
          <div className="scroll stack">
            <RulePicker city={form.city || undefined} value={form.rules} onChange={form.setRules} />
            <div className="later stack">
              <OtherAssistants isGuest={identity.kind === 'guest'} />
              <Leave />
            </div>
          </div>
        </section>
      )}
      sheet={(
        <form className="part" onSubmit={(event) => { event.preventDefault(); void form.save(); }}>
          <h2>Where and how much</h2>
          <div className="scroll">
            <div className="f">
              <select id="city" value={form.city} onChange={(event) => form.moveTo(event.target.value as City)}>
                {!form.city && <option value="">Choose</option>}
                {(facts?.cities ?? (form.city ? [{ name: form.city }] : [])).map(({ name }) => <option key={name}>{name}</option>)}
              </select>
              <label htmlFor="city">City</label><Icon name="down" />
            </div>
            {failed && !facts && <p className="f-problem" role="alert">Cities did not load. <button type="button" className="btn bare" onClick={retry}>Try again</button></p>}
            <Field id="address" enterKeyHint="done" label="Address" autoComplete="street-address" maxLength={200} value={form.address} onChange={(event) => form.setAddress(event.target.value)} help={form.place ? 'Arrival times are measured to your place.' : 'Arrival times are measured to the middle of the city.'} />
            <Button onClick={form.place ? form.forgetPlace : form.locate}><Icon name="pin" />{form.place ? 'Forget my place' : 'Measure to where I am'}</Button>
            <Field
              id="budget" label="Ask me again above, in rupees" inputMode="numeric" value={form.budget} onChange={(event) => form.setBudget(event.target.value.replace(/\D/g, ''))}
              help={`One yes is enough below this. Above ${rupees(limits.askAgainAbove)} I always ask twice.`}
            />
            <LanguagePick label="Genie answers in" value={answers.language} onChange={(next) => void answers.choose(next)} />
            {answers.failed ? <p className="f-problem" role="alert">I could not store the language. Please try again.</p> : <p className="soft">Counts from the next answer. You can speak and type in any language.</p>}
          </div>
          <div className="foot">
            {form.problem && <p className="f-problem" role="alert">{form.problem}</p>}
            {form.savedAt && <p className="soft" role="status">Saved at {clockTime(form.savedAt)}. It counts from the next bill.</p>}
            <Button type="submit" className="firm wide" busy={form.busy}>Save my rules</Button>
          </div>
        </form>
      )}
    />
  );
}

/** The rules of a person. Everything here is checked again on the server for every dish. */
export function ProfilePage() {
  const { identity, account } = useTheDesk();
  const gate = useGate('What you eat');
  if (gate && identity.kind !== 'user') return gate;
  if (account.profile || account.problem?.code === 'PROFILE_MISSING') return <Form />;
  return (
    <Frame
      label="Where and how much" turns="list" sheet={<div className="part" />}
      stage={(
        <section className="view page">
          <h1 className="big">What you eat</h1>
          {!account.problem ? <Wait label="Looking up your rules" slowText="Still looking up your rules, one moment." />
            : account.problem.code === 'UNAUTHENTICATED' ? <LoginEnded />
              : <Notice title="Your rules did not load" alert><p>{refusalWords(account.problem)}</p><div className="actions"><Button className="firm" onClick={() => void account.load()}>Try again</Button></div></Notice>}
        </section>
      )}
    />
  );
}
