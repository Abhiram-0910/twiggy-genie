'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useTheDesk } from '@/components/frame/DeskProvider';
import { Frame } from '@/components/frame/Frame';
import { useGate } from '@/components/frame/use-gate';
import { authClient, clearGuestToken, markSignedOut } from '@/components/lib/auth-client';
import { forgetLanguage, useWords } from '@/components/lib/use-language';
import { refusalWords } from '@/components/lib/refusal-words';
import { useChoices } from '@/components/lib/use-choices';
import { clockTime, rupees } from '@/components/lib/words';
import { LoginEnded, Notice } from '@/components/order/Notices';
import { Button } from '@/components/parts/Button';
import { Field } from '@/components/parts/Field';
import { Icon } from '@/components/parts/Icon';
import { LanguagePick } from '@/components/parts/LanguagePick';
import { RulePicker } from '@/components/parts/RulePicker';
import { SiteLinks } from '@/components/parts/SiteLinks';
import { Wait } from '@/components/parts/Wait';
import type { City } from '@/contract';
import { OtherAssistants } from './OtherAssistants';
import { useProfileForm } from './use-profile-form';

function Leave() {
  const { identity } = useTheDesk();
  const t = useWords();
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
      <p className="q">{isGuest ? t('You are a guest') : t('Logged in as {email}', { email: identity.email ?? '' })}</p>
      <p className="lead">{t(isGuest ? 'Your rules live in this browser only. Sign up and they stay with you.' : 'Your orders and rules stay with your account.')}</p>
      <div className="actions">
        {isGuest && <Link className="btn firm" href="/signup">{t('Sign up')}</Link>}
        {isGuest && <Link className="btn" href="/login">{t('Log in')}</Link>}
        <Button busy={busy} onClick={() => void leave()}>{t(isGuest ? 'Forget me here' : 'Log out')}</Button>
      </div>
      {stuck && <p className="f-problem" role="alert">{t('You are still logged in. I could not reach the server, please try again.')}</p>}
    </div>
  );
}

function Form() {
  const desk = useTheDesk();
  const { account, answers, identity, limits } = desk;
  const t = useWords();
  const form = useProfileForm(account.profile, desk);
  const { facts, failed, retry } = useChoices();
  return (
    <Frame
      label={t('Where and how much')} long
      stage={(
        <section className="view page">
          <h1 className="big">{t('What you eat')}</h1>
          <div className="scroll stack">
            <RulePicker city={form.city || undefined} value={form.rules} onChange={form.setRules} />
            <div className="later stack">
              <OtherAssistants isGuest={identity.kind === 'guest'} />
              <Leave />
              <SiteLinks />
            </div>
          </div>
        </section>
      )}
      sheet={(
        <form className="part" onSubmit={(event) => { event.preventDefault(); void form.save(); }}>
          <h2>{t('Where and how much')}</h2>
          <div className="scroll">
            <div className="f">
              <select id="city" value={form.city} onChange={(event) => form.moveTo(event.target.value as City)}>
                {!form.city && <option value="">{t('Choose')}</option>}
                {(facts?.cities ?? (form.city ? [{ name: form.city }] : [])).map(({ name }) => <option key={name}>{name}</option>)}
              </select>
              <label htmlFor="city">{t('City')}</label><Icon name="down" />
            </div>
            {failed && !facts && <p className="f-problem" role="alert">{t('Cities did not load.')} <button type="button" className="btn bare" onClick={retry}>{t('Try again')}</button></p>}
            <Field id="address" enterKeyHint="done" label={t('Address')} autoComplete="street-address" maxLength={200} value={form.address} onChange={(event) => form.setAddress(event.target.value)} help={t(form.place ? 'Arrival times are measured to your place.' : 'Arrival times are measured to the middle of the city.')} />
            <Button onClick={form.place ? form.forgetPlace : form.locate}><Icon name="pin" />{t(form.place ? 'Forget my place' : 'Measure to where I am')}</Button>
            <Field
              id="budget" label={t('Ask me again above, in rupees')} inputMode="numeric" value={form.budget} onChange={(event) => form.setBudget(event.target.value.replace(/\D/g, ''))}
              help={t('One yes is enough below this. Above {price} I always ask twice.', { price: rupees(limits.askAgainAbove) })}
            />
            <LanguagePick label={t('Genie answers in')} value={answers.language} onChange={(next) => void answers.choose(next)} />
            {answers.failed ? <p className="f-problem" role="alert">{t('I could not store the language. Please try again.')}</p> : <p className="soft">{t('Counts from the next answer. You can speak and type in any language.')}</p>}
          </div>
          <div className="foot">
            {form.problem && <p className="f-problem" role="alert">{form.problem}</p>}
            {form.savedAt && <p className="soft" role="status">{t('Saved at {time}. It counts from the next bill.', { time: clockTime(form.savedAt, t) })}</p>}
            <Button type="submit" className="firm wide" busy={form.busy}>{t('Save my rules')}</Button>
          </div>
        </form>
      )}
    />
  );
}

/** The rules of a person. Everything here is checked again on the server for every dish. */
export function ProfilePage() {
  const { identity, account, profileVersion } = useTheDesk();
  const t = useWords();
  const gate = useGate('What you eat');
  if (gate && identity.kind !== 'user') return gate;
  if (account.profile || account.problem?.code === 'PROFILE_MISSING') return <Form key={profileVersion} />;
  return (
    <Frame
      label={t('Where and how much')} turns="list" sheet={<div className="part" />}
      stage={(
        <section className="view page">
          <h1 className="big">{t('What you eat')}</h1>
          {!account.problem ? <Wait label={t('Looking up your rules')} slowText={t('Still looking up your rules, one moment.')} />
            : account.problem.code === 'UNAUTHENTICATED' ? <LoginEnded />
              : <Notice title={t('Your rules did not load')} alert><p>{refusalWords(account.problem, t)}</p><div className="actions"><Button className="firm" onClick={() => void account.load()}>{t('Try again')}</Button></div></Notice>}
        </section>
      )}
    />
  );
}
