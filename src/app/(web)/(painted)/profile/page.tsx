'use client';

import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { ALLERGENS, CITIES, DIETS, type Allergen, type City, type Diet, type Profile, type Refusal } from '@/contract';
import { RefusalBanner } from '@/components/RefusalBanner';
import { TokenManager } from '@/components/TokenManager';
import { fetchProfile, saveProfile } from '@/components/lib/api';

const DIET_HINTS: Record<Diet, string> = {
  veg: 'Veg dishes only',
  jain: 'Veg dishes marked Jain-friendly',
  eggetarian: 'Veg and egg dishes',
  nonveg: 'All dishes allowed by diet',
};

export default function ProfilePage() {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<Refusal | null>(null);
  const [saving, setSaving] = useState(false);
  const [refusal, setRefusal] = useState<Refusal | null>(null);
  const [savedProfile, setSavedProfile] = useState<Profile | null>(null);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [cityCoordNote, setCityCoordNote] = useState<string | null>(null);

  const [city, setCity] = useState<City>('Bengaluru');
  const [diet, setDiet] = useState<Diet>('veg');
  const [selectedAllergens, setSelectedAllergens] = useState<Allergen[]>([]);
  const [extraAllergies, setExtraAllergies] = useState('');
  const [budget, setBudget] = useState('500');
  const [addressText, setAddressText] = useState('');
  const [lat, setLat] = useState('');
  const [lng, setLng] = useState('');

  const applyProfile = useCallback((p: Profile) => {
    setSavedProfile(p);
    setCity(p.city);
    setDiet(p.diet);
    setSelectedAllergens(p.allergens);
    setExtraAllergies(p.unlabelled_allergies.join(', '));
    setBudget(p.budget !== null ? String(p.budget) : '');
    setAddressText(p.address?.text ?? '');
    setLat(p.address?.lat !== null && p.address?.lat !== undefined ? String(p.address.lat) : '');
    setLng(p.address?.lng !== null && p.address?.lng !== undefined ? String(p.address.lng) : '');
  }, []);

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    setRefusal(null);
    const res = await fetchProfile();
    if (res.ok) {
      applyProfile(res.profile);
    } else if (res.refusal.code !== 'PROFILE_MISSING') {
      setLoadError(res.refusal);
      setRefusal(res.refusal);
    }
    setLoading(false);
  }, [applyProfile]);

  useEffect(() => {
    const id = setTimeout(() => { void loadProfile(); }, 0);
    return () => clearTimeout(id);
  }, [loadProfile]);

  function handleCityChange(nextCity: City) {
    if (nextCity === city) return;
    setCity(nextCity);
    if (lat.trim() || lng.trim()) {
      setLat('');
      setLng('');
      setCityCoordNote('Map coordinates cleared because you changed city. Enter coordinates in the new city or leave blank for city middle.');
    } else {
      setCityCoordNote(null);
    }
  }

  async function handleSave(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (loadError) return;
    setRefusal(null);
    setSaveNotice(null);

    const parsedBudget = budget.trim() ? Number(budget) : null;
    if (parsedBudget !== null && (!Number.isInteger(parsedBudget) || parsedBudget <= 0)) {
      setRefusal({ code: 'INVALID_INPUT', message: 'Default budget must be a whole number of rupees above 0.' });
      return;
    }
    const trimmedAddr = addressText.trim();
    if (trimmedAddr && trimmedAddr.length < 3) {
      setRefusal({ code: 'INVALID_INPUT', message: 'Delivery address must be at least 3 characters, or leave it blank.' });
      return;
    }

    const hasLat = lat.trim().length > 0;
    const hasLng = lng.trim().length > 0;
    if (hasLat !== hasLng) {
      setRefusal({ code: 'INVALID_INPUT', message: 'Enter both latitude and longitude, or leave both blank.' });
      return;
    }
    const parsedLat = hasLat ? Number(lat.trim()) : null;
    const parsedLng = hasLng ? Number(lng.trim()) : null;
    if (parsedLat !== null && (!Number.isFinite(parsedLat) || parsedLat < -90 || parsedLat > 90)) {
      setRefusal({ code: 'INVALID_INPUT', message: 'Latitude must be between -90 and 90.' });
      return;
    }
    if (parsedLng !== null && (!Number.isFinite(parsedLng) || parsedLng < -180 || parsedLng > 180)) {
      setRefusal({ code: 'INVALID_INPUT', message: 'Longitude must be between -180 and 180.' });
      return;
    }
    if ((hasLat || hasLng) && !trimmedAddr) {
      setRefusal({ code: 'INVALID_INPUT', message: 'Enter a delivery address to save map coordinates, or leave coordinates blank.' });
      return;
    }

    const freeWords = extraAllergies.split(',').map((w) => w.trim()).filter(Boolean);
    setSaving(true);
    const res = await saveProfile({
      city,
      diet,
      allergens: [...selectedAllergens, ...freeWords],
      budget: parsedBudget,
      address: trimmedAddr ? { text: trimmedAddr, lat: parsedLat, lng: parsedLng } : null,
    });
    setSaving(false);

    if (!res.ok) {
      setRefusal(res.refusal);
      return;
    }
    applyProfile(res.profile);
    setCityCoordNote(null);
    setSaveNotice('Profile saved. Search, cart, and order checks use these rules now.');
  }

  if (loading) {
    return (
      <div className="container-ledger py-[var(--space-xl)]">
        <h1 className="text-2xl font-semibold">Delivery profile</h1>
        <p className="mt-[var(--space-sm)] text-[var(--color-ink-2)]">Loading profile…</p>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="container-ledger py-[var(--space-xl)]">
        <div className="mx-auto max-w-2xl flex flex-col gap-[var(--space-md)]">
          <h1 className="text-3xl font-semibold text-[var(--color-ink)]">Delivery profile</h1>
          <RefusalBanner refusal={loadError} />
          <div>
            <button type="button" onClick={() => void loadProfile()} className="btn-primary">
              Retry loading profile
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="container-ledger py-[var(--space-xl)]">
      <div className="mx-auto max-w-2xl flex flex-col gap-[var(--space-lg)]">
        <div>
          <h1 className="text-3xl font-semibold text-[var(--color-ink)]">Delivery profile</h1>
          <p className="mt-[var(--space-xs)] text-base text-[var(--color-ink-2)]">
            Your city, diet, and allergens apply to every search, menu check, and cart action.
          </p>
        </div>

        {refusal && <RefusalBanner refusal={refusal} />}

        <form onSubmit={handleSave} className="ledger-card p-[var(--space-lg)] flex flex-col gap-[var(--space-md)]">
          <div className="grid grid-cols-1 gap-[var(--space-md)] sm:grid-cols-2">
            <div>
              <label htmlFor="profile-city" className="block text-sm font-semibold text-[var(--color-ink)]">City</label>
              <select id="profile-city" value={city} onChange={(e) => handleCityChange(e.target.value as City)} className="field-input mt-[var(--space-2xs)]">
                {CITIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="profile-budget" className="block text-sm font-semibold text-[var(--color-ink)]">Default budget (₹, optional)</label>
              <input id="profile-budget" type="number" min={1} inputMode="numeric" value={budget} onChange={(e) => setBudget(e.target.value)} placeholder="500" className="field-input mt-[var(--space-2xs)]" />
            </div>
          </div>

          <fieldset className="border-0 p-0 m-0">
            <legend className="text-sm font-semibold text-[var(--color-ink)]">Diet</legend>
            <div className="mt-[var(--space-xs)] grid grid-cols-1 gap-[var(--space-xs)] sm:grid-cols-2">
              {DIETS.map((d) => (
                <label key={d} className={`flex items-start gap-[var(--space-xs)] rounded-[var(--radius-sm)] p-[var(--space-sm)] cursor-pointer ${diet === d ? 'bg-[var(--color-accent-soft)]' : 'bg-[var(--color-paper-2)]'}`}>
                  <input type="radio" name="diet" value={d} checked={diet === d} onChange={() => setDiet(d)} className="mt-[var(--space-2xs)] accent-[var(--color-accent)]" />
                  <span>
                    <span className="block text-sm font-semibold text-[var(--color-ink)]">{d}</span>
                    <span className="block text-xs text-[var(--color-ink-2)]">{DIET_HINTS[d]}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset className="border-0 p-0 m-0">
            <legend className="text-sm font-semibold text-[var(--color-ink)]">Labelled allergens to block</legend>
            <div className="mt-[var(--space-xs)] flex flex-wrap gap-[var(--space-xs)]">
              {ALLERGENS.map((item) => {
                const checked = selectedAllergens.includes(item);
                return (
                  <label key={item} className={`inline-flex items-center gap-[var(--space-xs)] rounded-[var(--radius-sm)] px-[var(--space-sm)] py-[var(--space-xs)] text-sm cursor-pointer ${checked ? 'bg-[var(--color-accent-soft)] font-semibold' : 'bg-[var(--color-paper-2)]'}`}>
                    <input type="checkbox" checked={checked} onChange={() => setSelectedAllergens((p) => p.includes(item) ? p.filter((a) => a !== item) : [...p, item])} className="accent-[var(--color-accent)]" />
                    <span>{item.replace('_', ' ')}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <div>
            <label htmlFor="profile-extra-allergies" className="block text-sm font-semibold text-[var(--color-ink)]">Other allergies (comma-separated)</label>
            <input id="profile-extra-allergies" type="text" value={extraAllergies} onChange={(e) => setExtraAllergies(e.target.value)} placeholder="sesame, mustard" className="field-input mt-[var(--space-2xs)]" />
            <p className="mt-[var(--space-2xs)] text-xs text-[var(--color-ink-2)]">Known synonyms map to labelled allergens; anything else is stored as not labelled.</p>
          </div>

          {savedProfile && savedProfile.unlabelled_allergies.length > 0 && (
            <div className="rounded-[var(--radius-sm)] bg-[var(--color-warn-soft)] p-[var(--space-sm)] text-sm text-[var(--color-ink)]">
              <strong className="font-semibold text-[var(--color-warn)]">Not labelled in dataset:</strong>{' '}
              {savedProfile.unlabelled_allergies.join(', ')}. The menu data does not tell whether dishes contain these.
            </div>
          )}

          <div className="border-t border-[var(--color-rule)] pt-[var(--space-md)]">
            <label htmlFor="profile-address" className="block text-sm font-semibold text-[var(--color-ink)]">Delivery address (optional)</label>
            <input id="profile-address" type="text" value={addressText} onChange={(e) => setAddressText(e.target.value)} placeholder="Indiranagar 12th Main, Bengaluru" className="field-input mt-[var(--space-2xs)]" />
            <div className="mt-[var(--space-sm)] grid grid-cols-2 gap-[var(--space-sm)]">
              <div>
                <label htmlFor="profile-lat" className="block text-xs text-[var(--color-ink-2)]">Latitude (optional)</label>
                <input id="profile-lat" type="number" step="any" value={lat} onChange={(e) => setLat(e.target.value)} placeholder="12.97" className="field-input mt-[var(--space-2xs)] min-h-10 text-sm" />
              </div>
              <div>
                <label htmlFor="profile-lng" className="block text-xs text-[var(--color-ink-2)]">Longitude (optional)</label>
                <input id="profile-lng" type="number" step="any" value={lng} onChange={(e) => setLng(e.target.value)} placeholder="77.64" className="field-input mt-[var(--space-2xs)] min-h-10 text-sm" />
              </div>
            </div>
            {cityCoordNote && (
              <p className="mt-[var(--space-xs)] text-xs font-semibold text-[var(--color-warn)]">{cityCoordNote}</p>
            )}
            <p className="mt-[var(--space-2xs)] text-xs text-[var(--color-ink-2)]">Without map coordinates, arrival time is measured from the middle of your city&apos;s restaurants.</p>
          </div>

          <div className="min-h-[1lh]" aria-live="polite">
            {saveNotice && <p className="text-sm font-semibold text-[var(--color-ok)]">{saveNotice}</p>}
          </div>
          <button type="submit" disabled={saving} aria-busy={saving} className="btn-primary self-start">
            {saving ? 'Saving profile…' : 'Save profile'}
          </button>
        </form>

        <TokenManager onRefusal={setRefusal} />
      </div>
    </div>
  );
}
