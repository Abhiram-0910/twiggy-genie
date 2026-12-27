'use client';

import { useCallback, useState, type FormEvent } from 'react';
import { ALLERGENS, CITIES, DIETS, profileSchema, type ProfileInput } from '@/contract/catalog';
import { Frame } from '@/components/frame/Frame';
import { clearGuestToken, getGuestToken } from '@/components/lib/auth-client';
import { timedFetch } from '@/components/lib/timed-fetch';
import { useFirstLoad } from '@/components/lib/use-first-load';
import { DIET_WORDS } from '@/components/lib/words';
import { Button } from '@/components/parts/Button';

async function saveRules(input: ProfileInput) {
  const result = await timedFetch('/api/profile', {
    method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(input),
  });
  return 'response' in result && result.response.ok;
}

function continueToConsent() {
  clearGuestToken();
  window.location.reload();
}

export function AssistantRules() {
  const [screen, setScreen] = useState<'loading' | 'retry' | 'form'>('loading');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);

  const bringRules = useCallback(async () => {
    setScreen('loading');
    const token = getGuestToken();
    if (!token) return setScreen('form');

    const result = await timedFetch('/api/profile', { headers: { authorization: `Bearer ${token}` } });
    if (!('response' in result)) return setScreen('retry');
    const raw = await result.response.json().catch(() => null);
    if (result.response.status === 401 || raw?.refusal?.code === 'PROFILE_MISSING') return setScreen('form');

    const guest = profileSchema.safeParse(raw?.profile);
    if (!result.response.ok || !guest.success) return setScreen('retry');
    const { city, diet, allergens, unlabelled_allergies, budget, address } = guest.data;
    if (!await saveRules({ city, diet, allergens: [...allergens, ...unlabelled_allergies], budget, address })) {
      return setScreen('retry');
    }
    continueToConsent();
  }, []);
  useFirstLoad(true, bringRules);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const data = new FormData(event.currentTarget);
    const city = CITIES.find((entry) => entry === data.get('city'));
    const diet = DIETS.find((entry) => entry === data.get('diet'));
    if (!city || !diet) return;
    const extra = String(data.get('other') ?? '').split(',').map((word) => word.trim()).filter(Boolean);
    setSaving(true);
    setError(false);
    if (await saveRules({ city, diet, allergens: [...data.getAll('allergens').map(String), ...extra], budget: null, address: null })) {
      continueToConsent();
    } else {
      setError(true);
      setSaving(false);
    }
  }

  return (
    <Frame label="Your food rules" stage={(
      <section className="view page">
        <h1 className="big">Your food rules</h1>
        <p className="lead">Twiggy checks these rules before an assistant can add a dish or place an order.</p>
      </section>
    )} sheet={(
      <section className="part">
        {screen === 'loading' && <p role="status">Checking for rules you saved as a guest…</p>}
        {screen === 'retry' && <>
          <p role="alert">Your guest rules could not be copied. Try again to keep them.</p>
          <Button onClick={() => void bringRules()}>Retry</Button>
        </>}
        {screen === 'form' && (
          <form onSubmit={(event) => void submit(event)}>
            <h2>Set your rules before connecting</h2>
            <div className="scroll stack">
              <div className="f">
                <select id="assistant-city" name="city" defaultValue="" required>
                  <option value="" disabled>Choose a city</option>
                  {CITIES.map((city) => <option key={city}>{city}</option>)}
                </select>
                <label htmlFor="assistant-city">City</label>
              </div>
              <div className="f">
                <select id="assistant-diet" name="diet" defaultValue="" required>
                  <option value="" disabled>Choose a diet</option>
                  {DIETS.map((diet) => <option value={diet} key={diet}>{DIET_WORDS[diet]}</option>)}
                </select>
                <label htmlFor="assistant-diet">Diet</label>
              </div>
              <fieldset>
                <legend>Allergies</legend>
                {ALLERGENS.map((allergen) => (
                  <div key={allergen}><label><input type="checkbox" name="allergens" value={allergen} /> {allergen.replace('_', ' ')}</label></div>
                ))}
              </fieldset>
              <div className="f">
                <input id="assistant-other" name="other" placeholder=" " maxLength={200} />
                <label htmlFor="assistant-other">Other foods to avoid, separated by commas</label>
              </div>
            </div>
            <div className="foot">
              <Button className="firm wide" type="submit" busy={saving}>Save and continue</Button>
              {error && <p role="alert">Twiggy could not save these rules. Check them and try again.</p>}
            </div>
          </form>
        )}
      </section>
    )} />
  );
}
