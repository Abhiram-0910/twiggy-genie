'use client';

import { useCallback, useState } from 'react';
import type { Profile, Refusal, Suggestions } from '@/contract';
import { fetchProfile, fetchSuggestions } from './api';
import { useFirstLoad } from './use-first-load';

/** The stored profile, and what this person orders or could order now. */
export function useAccount(active: boolean) {
  const [profile, setProfile] = useState<Profile | null>(null);
  /** PROFILE_MISSING, an ended login or no connection. */
  const [problem, setProblem] = useState<Refusal | null>(null);
  const [suggestions, setSuggestions] = useState<Suggestions | null>(null);

  const loadSuggestions = useCallback(async () => {
    const res = await fetchSuggestions();
    if (res.ok) setSuggestions(res);
  }, []);
  const load = useCallback(async () => {
    setProblem(null);
    const res = await fetchProfile();
    setProblem(res.ok ? null : res.refusal);
    if (!res.ok) return;
    setProfile(res.profile);
    void loadSuggestions();
  }, [loadSuggestions]);
  useFirstLoad(active, load);

  const hear = useCallback((next: Profile) => {
    setProfile(next);
    setProblem(null);
    void loadSuggestions();
  }, [loadSuggestions]);
  return { profile, problem, suggestions, load, hear, loadSuggestions };
}
export type Account = ReturnType<typeof useAccount>;
