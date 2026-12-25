'use client';

import type { RefObject } from 'react';
import type { LiveVoice, VoiceState } from '@/components/lib/use-live-voice';
import { useWords } from '@/components/lib/use-language';
import type { Sentence } from '@/components/words';
import { Button } from '@/components/parts/Button';
import { Icon, type IconName } from '@/components/parts/Icon';

const WORDS: Record<Exclude<VoiceState, 'off'>, { is: Sentence; more: Sentence; icon: IconName }> = {
  starting: { is: 'Getting ready', more: 'One moment.', icon: 'mic' },
  listening: { is: 'Listening', more: 'Say it your way. Say “stop” when you are done.', icon: 'mic' },
  thinking: { is: 'Thinking', more: 'I am looking for you.', icon: 'mic' },
  speaking: { is: 'Speaking', more: 'You can interrupt me.', icon: 'sound' },
};

/** The one button that starts and ends the voice. Its ring follows how loud he speaks, so he sees that he is heard. */
export function MicButton({ state, writing = false, buttonRef, onPress }: { state: VoiceState; writing?: boolean; buttonRef?: RefObject<HTMLButtonElement | null>; onPress: () => void }) {
  const t = useWords();
  const on = state !== 'off';
  return (
    <button ref={buttonRef} type="button" className={`btn round mic ${on || writing ? 'on' : ''}`} data-voice={on ? state : undefined} aria-label={t(on ? 'Turn the microphone off' : writing ? 'Stop listening' : 'Speak')} aria-pressed={on || writing} onClick={onPress}>
      <Icon name={on ? WORDS[state].icon : 'mic'} />
    </button>
  );
}

/** The state as a word, and beside it what he is saying right now. */
export function VoiceLine({ state, hearing }: { state: VoiceState; hearing: string }) {
  const t = useWords();
  if (state === 'off') return null;
  const { is, more } = WORDS[state];
  return <p className="voice-line" data-voice={state}><b role="status">{t(is)}</b><span>{state === 'listening' && hearing ? `“${hearing}”` : t(more)}</span></p>;
}

/** Before the first use. The facts stand in the terms of the Gemini API, "Unpaid Services". */
export function VoiceNote({ onStart, onClose }: { onStart: () => void; onClose: () => void }) {
  const t = useWords();
  return (
    <div className="notice voice-note" role="group" aria-label={t('Before you speak')}>
      <p>{t('While you talk, the sound goes to Google. Google may use it to improve its products, and people there may read it. So please say nothing private.')}</p>
      <div className="actions"><Button className="firm" autoFocus onClick={onStart}>{t('Start talking')}</Button><Button onClick={onClose}>{t('Not now')}</Button></div>
    </div>
  );
}

/** On every other page of the app, so that an open microphone is never out of sight. */
export function VoiceBar({ voice }: { voice: LiveVoice }) {
  const t = useWords();
  return <aside className="voice-bar night" aria-label={t('Voice')}><VoiceLine state={voice.state} hearing={voice.hearing} /><MicButton state={voice.state} onPress={voice.stop} /></aside>;
}
