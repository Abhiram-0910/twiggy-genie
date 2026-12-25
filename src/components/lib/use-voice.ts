'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { Sentence } from '@/components/words';
import type { AnswerLanguage } from '@/contract/policy';

export const VOICE_LANGUAGES = [
  { code: 'en-IN', label: 'English' },
  { code: 'hi-IN', label: 'Hindi' },
  { code: 'te-IN', label: 'Telugu' },
] as const;

export type VoiceLang = (typeof VOICE_LANGUAGES)[number]['code'];

type SpeechRecognitionInstance = {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

function getRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

const SPOKEN_YES_RE =
  /^(?:yes|yeah|yep|yup|sure|ok|okay|confirm|order|place\s+order|go\s+ahead|haan|han|ha|theek\s+hai|thik\s+hai|achha|accha|ji|हाँ|हां|जी|ठीक\s+है|ओके|अच्छा|అవును|సరే|ఓకే|ఆర్డర్\s*చేయండి)[.!?,।\s]*$/i;

/** Returns true when a spoken transcript is an order confirmation phrase that must never auto-order. */
export function isSpokenYes(text: string): boolean {
  return SPOKEN_YES_RE.test(text.trim());
}

function guessSpeechLang(text: string, fallback: VoiceLang): VoiceLang {
  if (/[\u0C00-\u0C7F]/.test(text)) return 'te-IN';
  if (/[\u0900-\u097F]/.test(text)) return 'hi-IN';
  return fallback;
}

/** He who wants answers in Telugu most likely speaks it. He can still pick another language for the microphone. */
const LIKELY: Partial<Record<AnswerLanguage, VoiceLang>> = { te: 'te-IN', hi: 'hi-IN' };

export function useVoice({ answers, onTranscript, onEnd }: { answers: AnswerLanguage; onTranscript: (text: string) => void; /** He has finished, with all that was heard. */ onEnd: (text: string) => void }) {
  const [mounted, setMounted] = useState(false);
  const [hasInput, setHasInput] = useState(false);
  const [hasOutput, setHasOutput] = useState(false);
  const [picked, setLang] = useState<VoiceLang | null>(null);
  const lang = picked ?? LIKELY[answers] ?? 'en-IN';
  const [listening, setListening] = useState(false);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<Sentence | null>(null);
  const recRef = useRef<SpeechRecognitionInstance | null>(null);
  const onTranscriptRef = useRef(onTranscript);
  const onEndRef = useRef(onEnd);

  useEffect(() => {
    onTranscriptRef.current = onTranscript;
    onEndRef.current = onEnd;
  }, [onTranscript, onEnd]);

  useEffect(() => {
    const id = setTimeout(() => {
      setMounted(true);
      setHasInput(Boolean(getRecognitionCtor()));
      setHasOutput(typeof window !== 'undefined' && 'speechSynthesis' in window);
    }, 0);
    return () => {
      clearTimeout(id);
      recRef.current?.abort();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  /** Ends listening at once and drops whatever would still be heard. */
  const cancelListening = useCallback(() => {
    const rec = recRef.current;
    recRef.current = null;
    if (rec) {
      rec.onresult = rec.onerror = rec.onend = null;
      rec.abort();
    }
    setListening(false);
  }, []);

  const startListening = useCallback(() => {
    const Ctor = getRecognitionCtor();
    if (!Ctor) {
      setNotice('Voice input is not supported in this browser.');
      return;
    }
    setNotice(null);
    try {
      cancelListening();
      const rec = new Ctor();
      rec.lang = lang;
      rec.interimResults = true;
      rec.maxAlternatives = 1;
      rec.continuous = false;
      let all = '';
      rec.onresult = (event) => {
        const parts: string[] = [];
        for (let i = 0; i < event.results.length; i += 1) {
          const item = event.results[i]?.[0]?.transcript;
          if (item) parts.push(item);
        }
        const heard = parts.join(' ').trim();
        if (heard) onTranscriptRef.current(all = heard);
      };
      rec.onerror = (event) => {
        setListening(false);
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setNotice('Microphone permission was denied. Type your request or allow microphone access.');
        } else if (event.error === 'no-speech') {
          setNotice('No speech was heard. Try speaking closer to the microphone.');
        } else if (event.error === 'audio-capture') {
          setNotice('No microphone was found on this device.');
        } else if (event.error !== 'aborted') {
          setNotice('Browser speech recognition could not finish. You can type your request instead.');
        }
      };
      rec.onend = () => {
        setListening(false);
        if (all) onEndRef.current(all);
      };
      recRef.current = rec;
      setListening(true);
      rec.start();
    } catch {
      setListening(false);
      setNotice('Could not start browser speech recognition.');
    }
  }, [lang, cancelListening]);

  const stopListening = useCallback(() => {
    recRef.current?.stop();
    setListening(false);
  }, []);

  const toggleSpeaking = useCallback((id: string, text: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setNotice('Read aloud is not supported in this browser.');
      return;
    }
    const synth = window.speechSynthesis;
    if (speakingId === id) {
      synth.cancel();
      setSpeakingId(null);
      return;
    }
    try {
      synth.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = guessSpeechLang(text, lang);
      utterance.onend = () => setSpeakingId((curr) => (curr === id ? null : curr));
      utterance.onerror = ({ error }) => {
        setSpeakingId((curr) => (curr === id ? null : curr));
        // Our own cancel() arrives here too.
        if (error !== 'interrupted' && error !== 'canceled') setNotice('Browser speech playback failed.');
      };
      setSpeakingId(id);
      synth.speak(utterance);
    } catch {
      setSpeakingId(null);
      setNotice('Browser speech playback is unavailable.');
    }
  }, [lang, speakingId]);

  const stopSpeaking = useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setSpeakingId(null);
  }, []);

  return {
    mounted,
    hasInput,
    hasOutput,
    lang,
    setLang,
    listening,
    startListening,
    stopListening,
    cancelListening,
    speakingId,
    toggleSpeaking,
    stopSpeaking,
    notice,
    clearNotice: () => setNotice(null),
  };
}
