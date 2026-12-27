'use client';

import { usePathname, useRouter } from 'next/navigation';
import { type RefObject, useCallback, useEffect, useRef, useState } from 'react';
import type { Language } from '@/agent/language';
import { canTalkLive, type LiveEnd, type LivePhase, openLive } from '@/voice/browser';
import { spokenIn } from '@/voice/sentences';
import type { Sentence } from '@/components/words';
import { apiFetch } from './api';
import { useFirstLoad } from './use-first-load';

export type VoiceState = 'off' | 'starting' | LivePhase;
/** What the voice shall read aloud. With a bill in it, `receipt_id` says which. */
export type Say = { text: string; receipt_id?: string };
export type SpokenMessage = { understood: string; heard: string; shown: string; language: string };

const AGREED = 'twiggy_voice_agreed';
const LANGUAGES: Language[] = ['English', 'Hinglish', 'Hindi', 'Telugu'];
export const languageNamed = (name: string): Language | undefined => LANGUAGES.find((one) => one === name);
/** The addresses that the voice may open. The first four keep the talk; the others belong to the site, and the voice ends there. */
const PAGES: Record<string, string> = {
  order: '/order', group: '/group', orders: '/orders', profile: '/profile', docs: '/docs', how_it_works: '/how-it-works', for_assistants: '/assistants',
};
const ENDS: Record<LiveEnd | 'hidden', Sentence> = {
  stop: 'The microphone is off.',
  silence: 'I heard nothing for a minute, so the microphone is off. Your cart is still here.',
  hidden: 'You left the page, so the microphone is off. Your cart is still here.',
  lost: 'The live voice broke off, and the microphone is off. Your cart is still here. Press the microphone to go on.',
};

type Options = {
  active: boolean;
  chatId: string;
  /** What he chose. Without it the language that he spoke counts. */
  language: Language | undefined;
  /** Sends one spoken message like a typed one. Resolves when the answer is there, with what to read aloud. `unsent`: he no longer wanted it. */
  ask: (message: SpokenMessage, wanted: () => boolean, /** The page with the bill was open. */ sees: boolean) => Promise<Say | null | 'unsent'>;
};

/** The live conversation. It stands behind all pages of the app, so it goes on when he opens another one. */
export function useLiveVoice({ active, chatId, language, ask }: Options) {
  /** Null until the server has said whether this visitor may use it. False sends the page to the microphone of the browser. */
  const [offered, setOffered] = useState<boolean | null>(null);
  const [state, setState] = useState<VoiceState>('off');
  /** The note before the first use is open. */
  const [asking, setAsking] = useState(false);
  const [hearing, setHearing] = useState('');
  const [notice, setNotice] = useState<Sentence | null>(null);
  const session = useRef<Awaited<ReturnType<typeof openLive>> | null>(null);
  /** Counts the starts, so that a session that opens after "stop" is closed again. */
  const run = useRef(0);
  const reading = useRef<Promise<unknown>>(Promise.resolve());
  const answered = useRef<Say | null>(null);
  const router = useRouter();
  const path = usePathname();
  const now = useRef({ ask, chatId, language, path });
  useEffect(() => { now.current = { ask, chatId, language, path }; });

  const load = useCallback(async () => {
    const res = canTalkLive() ? await apiFetch<{ live: boolean }>('/api/voice/session') : null;
    const live = Boolean(res?.ok && res.live);
    setOffered(live);
    return live;
  }, []);
  useFirstLoad(active, load);

  const off = useCallback((why: LiveEnd | 'hidden' | null) => {
    run.current += 1;
    session.current?.close();
    session.current = null;
    setState('off');
    setHearing('');
    setNotice(why && ENDS[why]);
  }, []);

  /** False when there is no live voice right now. The caller then takes the microphone of the browser. */
  const start = useCallback(async (level: RefObject<HTMLElement | null>): Promise<boolean> => {
    const mine = ++run.current;
    setAsking(false);
    setNotice(null);
    setHearing('');
    setState('starting');
    try { window.localStorage.setItem(AGREED, 'yes'); } catch { /* then the note comes again next time */ }
    // Both before any wait: a browser allows sound only right after a press.
    const context = new AudioContext();
    let microphone: MediaStream | undefined;
    const give = (words: Sentence | null) => {
      microphone?.getTracks().forEach((track) => track.stop());
      if (context.state !== 'closed') void context.close();
      if (run.current === mine) {
        setState('off');
        setNotice(words);
      }
    };
    try {
      microphone = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, autoGainControl: true, noiseSuppression: false, channelCount: 1 } });
    } catch (error) {
      const refused = error instanceof DOMException && error.name === 'NotAllowedError';
      give(refused ? 'The browser did not allow the microphone. Allow it in the address bar, or type your wish.' : 'I found no microphone on this device. You can type your wish.');
      return true; // the microphone of the browser would fail as well
    }
    const key = await apiFetch<{ token: string; model: string }>('/api/voice/session', { method: 'POST' });
    if (run.current !== mine) { give(null); return true; }
    if (!key.ok) { give(null); setOffered(false); return false; }
    try {
      const opened = await openLive({
        token: key.token, model: key.model, context, microphone,
        hooks: {
          ask: async (message, wanted) => {
            setHearing('');
            await reading.current; // the server must know that the bill was read before it gets the yes
            if (!wanted()) return null;
            const sees = now.current.path === PAGES.order;
            if (!sees) router.push(PAGES.order!);
            const say = message.understood.trim() ? await now.current.ask(message, wanted, sees).catch(() => null) : null;
            if (say === 'unsent') return null;
            answered.current = say;
            return say?.text ?? spokenIn(now.current.language ?? languageNamed(message.language) ?? 'English').lost;
          },
          open: (page) => { if (PAGES[page]) router.push(PAGES[page]); },
          phase: setState,
          hearing: setHearing,
          level: (loud) => level.current?.style.setProperty('--loud', loud.toFixed(2)),
          read: (said) => {
            const { receipt_id } = answered.current ?? {};
            answered.current = null;
            if (receipt_id) reading.current = apiFetch('/api/voice/read', { method: 'POST', body: JSON.stringify({ id: now.current.chatId, receipt_id, said: said.slice(0, 4000) }) });
          },
          end: off,
        },
      });
      if (run.current !== mine) { opened.close(); return true; }
      session.current = opened;
      if (document.hidden) off('hidden'); // he left while it was opening
      return true;
    } catch {
      give(null);
      if (run.current !== mine) return true;
      setOffered(false);
      return false;
    }
  }, [off, router]);

  useEffect(() => {
    const hidden = () => { if (document.hidden && session.current) off('hidden'); };
    document.addEventListener('visibilitychange', hidden);
    return () => {
      document.removeEventListener('visibilitychange', hidden);
      run.current += 1;
      session.current?.close();
      session.current = null;
    };
  }, [off]);

  return {
    /** Also right when he presses before the server has answered. */
    canLive: async () => offered ?? (active ? load() : false),
    offered, state, on: state !== 'off', asking, hearing, notice, start,
    /** The first press: the note comes before any sound leaves the device. */
    mustAsk: () => { try { return window.localStorage.getItem(AGREED) === null; } catch { return true; } },
    setAsking,
    stop: useCallback(() => off('stop'), [off]),
    /** He typed or tapped while the voice was reading. */
    hush: useCallback(() => session.current?.hush(), []),
    clearNotice: useCallback(() => setNotice(null), []),
  };
}
export type LiveVoice = ReturnType<typeof useLiveVoice>;
