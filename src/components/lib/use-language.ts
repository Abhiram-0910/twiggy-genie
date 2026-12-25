'use client';

import { useCallback, useState, useSyncExternalStore } from 'react';
import { ANSWER_LANGUAGES, type AnswerLanguage } from '@/contract/policy';
import { pageLanguage, WORDS, type Words } from '@/components/words';
import { apiFetch } from './api';
import { useFirstLoad } from './use-first-load';

/** Each in its own script, so that everybody finds his own. */
export const LANGUAGE_NAMES: Record<Exclude<AnswerLanguage, 'auto'>, string> = { en: 'English', hi: 'हिन्दी', te: 'తెలుగు', hinglish: 'Hinglish' };

const KEY = 'twiggy_language';
/** The choice was made before the server knew this person: by a visitor, or by a guest who signs up. It goes along once. */
const WAITS = 'twiggy_language_waits';
const CHANGED = 'twiggy-language-change';

const isChoice = (value: string | null): value is AnswerLanguage => ANSWER_LANGUAGES.some((one) => one === value);
/** For a browser that forbids storage: the choice then lives as long as the page. */
let here: AnswerLanguage = 'auto';
function stored(): AnswerLanguage {
  try {
    const value = window.localStorage.getItem(KEY);
    return isChoice(value) ? value : here;
  } catch { return here; }
}
function keep(next: AnswerLanguage) {
  here = next;
  try { window.localStorage.setItem(KEY, next); } catch { /* `here` has it */ }
  window.dispatchEvent(new Event(CHANGED));
}
function waits(next?: boolean): boolean {
  try {
    if (next !== undefined) window.localStorage.setItem(WAITS, next ? 'yes' : 'no');
    return window.localStorage.getItem(WAITS) === 'yes';
  } catch { return false; }
}
function subscribe(onChange: () => void) {
  window.addEventListener(CHANGED, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(CHANGED, onChange);
    window.removeEventListener('storage', onChange);
  };
}
/** The choice of the last person must not greet the next one. */
export function forgetLanguage() {
  waits(false);
  keep('auto');
}
export const useStoredLanguage = () => useSyncExternalStore(subscribe, stored, () => 'auto' as const);

/** The sentences of the page in the language of the user. */
export const useWords = (): Words => WORDS[pageLanguage(useStoredLanguage())];

const send = (language: AnswerLanguage) => apiFetch<{ language: AnswerLanguage }>('/api/language', { method: 'PUT', body: JSON.stringify({ language }) });

/** The language of the answers. The server has the last word; the browser keeps a copy, so that the next page starts in it. */
export function useLanguage(active: boolean) {
  const language = useStoredLanguage();
  const [failed, setFailed] = useState(false);
  const load = useCallback(async () => {
    if (waits()) {
      const sent = await send(stored());
      if (sent.ok) waits(false);
      return;
    }
    const res = await apiFetch<{ language: AnswerLanguage }>('/api/language');
    if (res.ok) keep(res.language);
  }, []);
  useFirstLoad(active, load);

  const choose = useCallback(async (next: AnswerLanguage) => {
    const before = stored();
    keep(next);
    setFailed(false);
    if (!active) return void waits(true);
    const sent = await send(next);
    if (sent.ok) return;
    keep(before);
    setFailed(true);
  }, [active]);
  /** Genie has stored it already: "reply in Telugu". */
  const hear = useCallback((next: AnswerLanguage) => { setFailed(false); keep(next); }, []);
  /** A new account gets what is chosen now. */
  const takeAlong = useCallback(() => { waits(true); }, []);
  return { language, choose, hear, takeAlong, failed };
}
