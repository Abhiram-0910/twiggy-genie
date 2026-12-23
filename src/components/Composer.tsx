import type { FormEvent, ReactNode } from 'react';
import { MAX_MESSAGE_CHARS } from '@/contract';
import { VOICE_LANGUAGES, type VoiceLang, type useVoice } from './lib/use-voice';

type ComposerProps = {
  /** Nothing is said yet, so this is the first request and not a reply. */
  fresh: boolean;
  value: string;
  onChange: (text: string) => void;
  onSubmit: () => void;
  busy: boolean;
  placing: boolean;
  onStop: () => void;
  voice: ReturnType<typeof useVoice>;
  /** The text in the box was heard, not typed. */
  spoken: boolean;
  spokenNotice: string | null;
  children?: ReactNode;
};

export function Composer({ fresh, value, onChange, onSubmit, busy, placing, onStop, voice, spoken, spokenNotice, children }: ComposerProps) {
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    onSubmit();
  }
  return (
    <form onSubmit={submit} className="grid gap-3">
      {children}
      <div className="reply-row">
        <label htmlFor="chat-prompt" className="sr-only">{fresh ? 'What are you hungry for?' : 'Reply to Genie'}</label>
        <input
          id="chat-prompt"
          type="text"
          maxLength={MAX_MESSAGE_CHARS}
          enterKeyHint="send"
          autoComplete="off"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={fresh ? 'Something spicy under ₹300, no peanuts' : 'Make it two, or swap it for something less spicy'}
          className="field-input"
        />
        {busy ? (
          <button type="button" disabled={placing} onClick={onStop} className="btn-quiet">{placing ? 'Placing order…' : 'Stop'}</button>
        ) : (
          <button type="submit" disabled={!value.trim()} className="btn-quiet">Send</button>
        )}
      </div>
      {spokenNotice && <p role="alert" className="once-more">{spokenNotice}</p>}
      {voice.mounted && (
        <div className="reply-tools">
          {voice.hasInput ? (
            <>
              <button
                type="button" aria-pressed={voice.listening} className="btn-mini"
                onClick={voice.listening ? voice.stopListening : voice.startListening}
              >
                {voice.listening ? 'Stop listening' : 'Speak'}
              </button>
              <label className="flex items-center gap-2">
                Voice:
                <select value={voice.lang} onChange={(e) => voice.setLang(e.target.value as VoiceLang)}>
                  {VOICE_LANGUAGES.map(({ code, label }) => <option key={code} value={code}>{label}</option>)}
                </select>
              </label>
              {spoken && <span>This is what I heard. Check it before you press Send.</span>}
            </>
          ) : <span>Voice input is unavailable in this browser.</span>}
          {!voice.hasOutput && <span>Read aloud is unavailable in this browser.</span>}
          {voice.notice && <b role="status">{voice.notice}</b>}
        </div>
      )}
    </form>
  );
}
