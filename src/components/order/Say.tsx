'use client';

import { type FormEvent, type KeyboardEvent, type ReactNode, useState } from 'react';
import { useTheDesk } from '@/components/frame/DeskProvider';
import { needsCity, useEnter } from '@/components/frame/use-enter';
import { hasAccount } from '@/components/lib/identity';
import { isSpokenYes, type useVoice, VOICE_LANGUAGES, type VoiceLang } from '@/components/lib/use-voice';
import { LiveButton } from '@/components/parts/Button';
import { Icon } from '@/components/parts/Icon';
import { Wait } from '@/components/parts/Wait';
import { type City, CITIES, MAX_MESSAGE_CHARS } from '@/contract';
import { CityChips, WishChips } from './Chips';

type SayProps = { menu: ReactNode; small: boolean; voice: ReturnType<typeof useVoice>; hasBill: boolean };
const cityIn = (text: string) => CITIES.find((city) => new RegExp(`\\b${city}\\b`, 'i').test(text));

/** The one field of the app. The same in every state, so the hand always finds it. */
export function Say({ menu, small, voice, hasBill }: SayProps) {
  const { identity, draft, chat, account, send, stop } = useTheDesk();
  const [hint, setHint] = useState<string | null>(null);
  const { enter, entering } = useEnter();
  const text = draft.text.trim();
  const nobody = needsCity({ identity, account });

  const start = async (city: City) => setHint(await enter(city));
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
    send(text, draft.spoken);
  }
  function keys(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    event.currentTarget.form?.requestSubmit();
  }
  const listen = () => {
    setHint(null);
    if (voice.listening) voice.stopListening();
    else voice.startListening();
  };
  const note = hint ?? voice.notice ?? (voice.listening ? 'I am listening. Your words appear in the field.' : draft.spoken && text ? 'This is what I heard. Check it before you send it.' : null);

  return (
    <section className="say" aria-label="Your message" data-small={small || undefined}>
      {!small && (nobody ? <CityChips busy={entering} onPick={(city) => void start(city)} /> : <WishChips />)}
      {identity.kind === 'loading' && <Wait quiet label="Checking your session" slowText="Still checking your session, one moment." />}
      {identity.kind === 'offline' && <p className="hint" role="alert">I cannot reach the server. <button type="button" className="btn bare" onClick={() => window.location.reload()}>Try again</button></p>}
      {note && <p className="hint" role="status">{note}</p>}
      <form onSubmit={submit}>
        {menu}
        <div className="field">
          <textarea
            rows={1} value={draft.text} maxLength={MAX_MESSAGE_CHARS} aria-label={small ? 'Your next message' : 'What do you want to eat?'} enterKeyHint="send"
            placeholder={small ? 'Change or ask' : 'Say what you feel like, what you never eat, and what it may cost'}
            onChange={(event) => { setHint(null); draft.set(event.target.value, draft.spoken && event.target.value !== ''); }} onKeyDown={keys}
          />
          <div className="bar">
            {voice.hasInput && (
              <button type="button" className={`btn round mic ${voice.listening ? 'on' : ''}`} aria-label={voice.listening ? 'Stop listening' : 'Speak'} aria-pressed={voice.listening} onClick={listen}><Icon name="mic" /></button>
            )}
            {voice.hasInput && (
              <span className="pick">
                <select aria-label="Language of your voice" value={voice.lang} onChange={(event) => voice.setLang(event.target.value as VoiceLang)}>
                  {VOICE_LANGUAGES.map(({ code, label }) => <option key={code} value={code}>{label}</option>)}
                </select>
                <Icon name="down" />
              </span>
            )}
            {chat.isBusy
              ? <button type="button" className="btn" style={{ marginLeft: 'auto' }} disabled={chat.yesBusyReceiptId !== null} onClick={stop}>Stop</button>
              : small ? <button type="submit" className="btn firm" style={{ marginLeft: 'auto' }} disabled={!text}>Send</button>
                : <LiveButton type="submit" ready={Boolean(text)} disabled={!text || identity.kind === 'loading'} busy={draft.queued}>Ask Genie</LiveButton>}
          </div>
        </div>
      </form>
    </section>
  );
}
