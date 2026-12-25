'use client';

import { type FormEvent, type KeyboardEvent, type ReactNode, useEffect, useRef, useState } from 'react';
import { useTheDesk } from '@/components/frame/DeskProvider';
import { needsCity, useEnter } from '@/components/frame/use-enter';
import { useWords } from '@/components/lib/use-language';
import type { Sentence } from '@/components/words';
import { hasAccount } from '@/components/lib/identity';
import { isSpokenYes, type useVoice, VOICE_LANGUAGES, type VoiceLang } from '@/components/lib/use-voice';
import { LiveButton } from '@/components/parts/Button';
import { Icon } from '@/components/parts/Icon';
import { LanguagePick } from '@/components/parts/LanguagePick';
import { Wait } from '@/components/parts/Wait';
import { type City, CITIES, MAX_MESSAGE_CHARS } from '@/contract';
import { CityChips, WishChips } from './Chips';
import { MicButton, VoiceLine, VoiceNote } from './VoiceParts';

type SayProps = {
  menu: ReactNode; small: boolean; voice: ReturnType<typeof useVoice>; hasBill: boolean;
  /** The cleaned sentence in the field, and what the browser heard. */
  cleaned: { understood: string; heard: string } | null;
};
const cityIn = (text: string) => CITIES.find((city) => new RegExp(`\\b${city}\\b`, 'i').test(text));

/** The one field of the app. The same in every state, so the hand always finds it. */
export function Say({ menu, small, voice, hasBill, cleaned }: SayProps) {
  const { identity, draft, chat, account, answers, send, stop, voice: live } = useTheDesk();
  const t = useWords();
  const mic = useRef<HTMLButtonElement>(null);
  /** A sentence of the page, or a refusal that is in his language already. */
  const [hint, setHintText] = useState<string | null>(null);
  const setHint = (text: Sentence | null) => setHintText(text);
  const { enter, entering } = useEnter();
  const text = draft.text.trim();
  const nobody = needsCity({ identity, account });

  const start = async (city: City) => {
    const problem = await enter(city);
    if (problem) draft.talkLater(false);
    setHintText(problem);
  };
  function submit(event: FormEvent) {
    event.preventDefault();
    if (!text || chat.isBusy || draft.queued) return;
    voice.cancelListening();
    // Rooms are loud: a spoken yes never orders.
    if (draft.spoken && hasBill && isSpokenYes(text)) {
      setHint('I heard a yes. An order needs your tap, so please press the button on the bill.');
      draft.set('');
      return;
    }
    if (nobody) {
      if (entering) {
        draft.queue(true);
        return;
      }
      const city = cityIn(text);
      return city ? void start(city) : setHint('One thing first: where are you? Tap your city and I start.');
    }
    if (!hasAccount(identity)) return; // still loading, or offline, which stands above the field
    setHint(null);
    draft.set('');
    // Once he has changed the sentence himself, it stands for itself.
    send(text, draft.spoken, cleaned?.understood === text ? cleaned.heard : undefined);
  }
  function keys(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    event.currentTarget.form?.requestSubmit();
  }
  /** Never two at once: what reads or listens in the browser ends before the live voice starts. */
  async function talk() {
    voice.cancelListening();
    voice.stopSpeaking();
    if (await live.start(mic)) return;
    setHint(voice.hasInput ? 'I cannot talk with you right now, but I write down what you say.' : 'I cannot listen right now. Please type your wish.');
    if (voice.hasInput) voice.startListening();
  }
  const listen = async () => {
    setHint(null);
    if (live.on) return live.stop();
    if (voice.listening) return voice.stopListening();
    if (entering) {
      draft.talkLater(true);
      return setHint('One moment, I am getting ready.');
    }
    if (!await live.canLive()) return voice.startListening();
    if (live.mustAsk()) live.setAsking(true);
    else void talk();
  };
  // He pressed while his guest account was being made. The page is built anew for the guest, and the press waits beside the draft.
  const known = !entering && !nobody && live.offered !== null;
  useEffect(() => {
    if (!known || !draft.talkRef.current) return;
    const timer = setTimeout(() => {
      draft.talkLater(false);
      void listen();
    }, 0);
    return () => clearTimeout(timer);
  });
  const canSpeak = voice.hasInput || Boolean(live.offered) || live.on;
  const note: string | null = live.on ? null : hint ?? live.notice ?? voice.notice ?? (answers.failed ? t('I could not store the language. Please try again.') : voice.listening ? t('I am listening. Your words appear in the field.') : draft.spoken && text ? t('This is what I heard. Check it before you send it.') : null);

  return (
    <section className="say" aria-label={t('Your message')} data-small={small || undefined}>
      {!small && !live.on && !live.asking && (nobody ? <CityChips busy={entering} onPick={(city) => void start(city)} /> : <WishChips />)}
      {identity.kind === 'loading' && <Wait quiet label={t('Checking your session')} slowText={t('Still checking your session, one moment.')} />}
      {identity.kind === 'offline' && <p className="hint" role="alert">{t('I cannot reach the server.')} <button type="button" className="btn bare" onClick={() => window.location.reload()}>{t('Try again')}</button></p>}
      {live.asking && <VoiceNote onStart={() => void talk()} onClose={() => live.setAsking(false)} />}
      <VoiceLine state={live.state} hearing={live.hearing} />
      {note && <p className="hint" role="status">{t.any(note)}</p>}
      {/* The note takes the place of the field, so that a low window has room for both of its buttons. */}
      <form onSubmit={submit} hidden={live.asking}>
        {menu}
        <div className="field">
          <textarea
            rows={1} value={draft.text} maxLength={MAX_MESSAGE_CHARS} aria-label={t(small ? 'Your next message' : 'What do you want to eat?')} enterKeyHint="send"
            placeholder={t(small ? 'Change or ask' : 'Say what you feel like, what you never eat, and what it may cost')}
            onChange={(event) => { setHint(null); draft.set(event.target.value, draft.spoken && event.target.value !== ''); }} onKeyDown={keys}
          />
          <div className="bar">
            {canSpeak && <MicButton state={live.state} writing={voice.listening} buttonRef={mic} onPress={() => void listen()} />}
            <LanguagePick small id="answer-language-here" label={t('Language of Genie’s answers')} value={answers.language} onChange={(next) => void answers.choose(next)} />
            {voice.hasInput && !live.offered && (
              <span className="pick">
                <select aria-label={t('Language of your voice')} value={voice.lang} onChange={(event) => voice.setLang(event.target.value as VoiceLang)}>
                  {VOICE_LANGUAGES.map(({ code, label }) => <option key={code} value={code}>{label}</option>)}
                </select>
                <Icon name="down" />
              </span>
            )}
            {chat.isBusy
              ? <button type="button" className="btn" style={{ marginLeft: 'auto' }} disabled={chat.yesBusyReceiptId !== null} onClick={stop}>{t('Stop')}</button>
              : small ? <button type="submit" className="btn firm" style={{ marginLeft: 'auto' }} disabled={!text}>{t('Send')}</button>
                : <LiveButton type="submit" ready={Boolean(text)} disabled={!text || identity.kind === 'loading'} busy={draft.queued}>{t('Ask Genie')}</LiveButton>}
          </div>
        </div>
      </form>
    </section>
  );
}
