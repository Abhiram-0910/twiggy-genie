'use client';

import { useState } from 'react';
import { saveProfile } from '@/components/lib/api';
import { refusalWords } from '@/components/lib/refusal-words';
import { useWords } from '@/components/lib/use-language';
import type { Desk } from '@/components/lib/use-desk';
import { type EatingRules, wordsOf } from '@/components/parts/RulePicker';
import type { City, Profile } from '@/contract';

type Place = { lat: number; lng: number } | null;
const START = { diet: 'nonveg' as const, allergens: [], words: '' };

/** The profile as fields. Nothing is stored until Save, and the page says when the server has it. */
export function useProfileForm(profile: Profile | null, { rulesChanged }: Pick<Desk, 'rulesChanged'>) {
  const t = useWords();
  const [rules, setRules] = useState<EatingRules>(profile ? { diet: profile.diet, allergens: profile.allergens, words: profile.unlabelled_allergies.join(', ') } : START);
  const [city, setCity] = useState<City | ''>(profile?.city ?? '');
  const [address, setAddress] = useState(profile?.address?.text ?? '');
  const [place, setPlace] = useState<Place>(profile?.address?.lat != null && profile.address.lng != null ? { lat: profile.address.lat, lng: profile.address.lng } : null);
  const [budget, setBudget] = useState(profile?.budget ? String(profile.budget) : '');
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /** Any change means that the page no longer shows what is stored. */
  const touch = <T,>(set: (value: T) => void) => (value: T) => {
    set(value);
    setSavedAt(null);
    setProblem(null);
  };

  function locate() {
    setProblem(null);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => touch(setPlace)({ lat: Number(coords.latitude.toFixed(5)), lng: Number(coords.longitude.toFixed(5)) }),
      () => setProblem(t('I could not find your place. I measure to the middle of the city then.')),
    );
  }
  async function save() {
    if (!city) return setProblem(t('Choose your city first.'));
    const amount = budget.trim() ? Number(budget) : null;
    if (amount !== null && (!Number.isInteger(amount) || amount < 1)) return setProblem(t('The amount must be a whole number of rupees.'));
    if (place && !address.trim()) return setProblem(t('Write your address too, the place alone does not tell a rider the door.'));
    setBusy(true);
    const res = await saveProfile({
      city, diet: rules.diet, allergens: [...rules.allergens, ...wordsOf(rules.words)], budget: amount,
      address: address.trim() ? { text: address.trim(), lat: place?.lat ?? null, lng: place?.lng ?? null } : null,
    });
    setBusy(false);
    if (!res.ok) return setProblem(refusalWords(res.refusal, t));
    rulesChanged(res.profile);
    setProblem(null);
    setSavedAt(new Date().toISOString());
  }
  return {
    rules, city, address, place, budget, savedAt, problem, busy, save, locate,
    setRules: touch(setRules), setAddress: touch(setAddress), setBudget: touch(setBudget), forgetPlace: () => touch(setPlace)(null),
    /** Another city: the old address is not there. */
    moveTo: (next: City) => { touch(setCity)(next); setAddress(''); setPlace(null); },
  };
}
