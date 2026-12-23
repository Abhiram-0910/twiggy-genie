'use client';

import { type FormEvent, type KeyboardEvent, type ReactNode, useState } from 'react';
import { useTheDesk } from '@/components/frame/DeskProvider';
import { saveProfile } from '@/components/lib/api';
import { enterAsGuest, FIRST_RULES } from '@/components/lib/enter';
import { refusalWords } from '@/components/lib/refusal-words';
import { isSpokenYes, type useVoice, VOICE_LANGUAGES, type VoiceLang } from '@/components/lib/use-voice';
import { LiveButton } from '@/components/parts/Button';
import { Icon } from '@/components/parts/Icon';
import { type City, CITIES, MAX_MESSAGE_CHARS } from '@/contract';
import { CityChips, WishChips } from './Chips';

type SayProps = { menu: ReactNode; small: boolean; voice: ReturnType<typeof useVoice>; hasBill: boolean };
const cityIn = (text: string) => CITIES.find((city) => new RegExp(`\\b${city}\\b`, 'i').test(text));

/** The one field of the app. The same in every state, so the hand always finds it. */
export function Say({ menu, small, voice, hasBill }: SayProps) {
  const { identity, draft, chat, account, send } = useTheDesk();
  const [hint, setHint] = useState<string | null>(null);
  const [entering, setEntering] = useState(false);
  const text = draft.text.trim();
  const nobody = identity.kind === 'nobody' || account.problem?.code === 'PROFILE_MISSING';

  async function enter(city: City) {
    setEntering(true);
    if (identity.kind === 'user') {
      const res = await saveProfile({ ...FIRST_RULES, city, address: null });
      if (res.ok) account.hear(res.profile);
      else setHint(refusalWords(res.refusal));
    } else {
      const problem = await enterAsGuest(city, text, draft.spoken);
      if (problem) setHint(refusalWords(problem));
      else draft.set('');
    }
    setEntering(false);
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    if (!text || chat.isBusy || entering) return;
    voice.cancelListening();
    // Rooms are loud: a spoken yes never orders.
    if (draft.spoken && hasBill && isSpokenYes(text)) {
      setHint('I heard a yes. An order needs your tap, so please press the button on the bill.');
      draft.set('');
      return;
    }
    if (nobody) {
      const city = cityIn(text);
      return city ? void enter(city) : setHint('One thing first: where are you? Tap your city and I start.');
    }
    if (identity.kind !== 'guest' && identity.kind !== 'user') return setHint('I cannot reach the server right now. Please try again in a moment.');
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
      {!small && (nobody ? <CityChips busy={entering} onPick={(city) => void enter(city)} /> : <WishChips />)}
      {note && <p className="hint" role="status">{note}</p>}
      <form onSubmit={submit}>
        {menu}
        <div className="field">
          <textarea
            rows={1} value={draft.text} maxLength={MAX_MESSAGE_CHARS} aria-label={small ? 'Your next message' : 'What do you want to eat?'} enterKeyHint="send"
            placeholder={small ? 'Change something, or ask' : 'Say what you feel like, what you never eat, and what it may cost'}
            onChange={(event) => { setHint(null); draft.set(event.target.value, draft.spoken && event.target.value !== ''); }} onKeyDown={keys}
          />
          <div className="bar">
            {voice.hasInput && (
              <button type="button" className={`btn round mic ${voice.listening ? 'on' : ''}`} aria-label={voice.listening ? 'Stop listening' : 'Speak'} aria-pressed={voice.listening} onClick={listen}><Icon name="mic" /></button>
            )}
            {voice.hasInput && (
              <select aria-label="Language of your voice" value={voice.lang} onChange={(event) => voice.setLang(event.target.value as VoiceLang)}>
                {VOICE_LANGUAGES.map(({ code, label }) => <option key={code} value={code}>{label}</option>)}
              </select>
            )}
            {chat.isBusy
              ? <button type="button" className="btn" style={{ marginLeft: 'auto' }} onClick={() => void chat.stop()}>Stop</button>
              : small ? <button type="submit" className="btn firm" style={{ marginLeft: 'auto' }} disabled={!text}>Send</button>
                : <LiveButton type="submit" ready={Boolean(text)} disabled={!text} busy={entering}>Ask Genie</LiveButton>}
          </div>
        </div>
      </form>
    </section>
  );
}
