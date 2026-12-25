import type { Profile } from '@/contract';
import type { Sentence } from '@/components/words';
import { authClient, clearGuestToken } from '@/components/lib/auth-client';
import { timedFetch } from '@/components/lib/timed-fetch';

type Input = { email: string; password: string; name?: string };
export const NO_NETWORK: Sentence = 'I cannot reach the server. Check your connection and try again.';

/** With the new cookie only, because the guest token would still speak for the guest. */
async function ask(init?: RequestInit): Promise<{ ok: boolean; refusal?: { code: string } } | null> {
  const res = await timedFetch('/api/profile', init);
  return 'response' in res ? res.response.json().catch(() => null) as Promise<{ ok: boolean } | null> : null;
}

/**
 * The rules of a guest go with them into an account that has none yet, before the guest token goes. That is a new one, and also
 * one whose sign-up got no answer, so that its owner comes in by the login.
 */
async function takeRulesAlong({ city, diet, allergens, unlabelled_allergies, budget, address }: Profile): Promise<boolean> {
  const own = await ask();
  if (own?.refusal?.code !== 'PROFILE_MISSING') return own?.ok ?? false;
  const sent = await ask({
    method: 'PUT', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ city, diet, allergens: [...allergens, ...unlabelled_allergies], budget, address }),
  });
  return sent?.ok ?? false;
}

export type Entered = { wrong: string | null; made: boolean };
const RULES_LEFT: Sentence = 'Your account is ready, but your rules did not come with you yet. Press the button again, I keep them until then.';

/** Logs in, or signs up when there is a name. `made`: the account exists, so another try only takes the rules along. */
export async function enterAccount({ email, password, name }: Input, guest: Profile | null, made = false): Promise<Entered> {
  try {
    const { error } = made ? { error: null } : name ? await authClient.signUp.email({ name, email, password }) : await authClient.signIn.email({ email, password });
    if (error) {
      if (error.status === 429) return { wrong: 'That were many tries. Wait a minute, then try again.', made: false };
      return { wrong: error.message ?? (error.status ? 'That did not work. Check your email and password.' : NO_NETWORK), made: false };
    }
    // The guest stays signed in here until the rules have arrived, so an allergy is never lost.
    if (guest && !(await takeRulesAlong(guest))) return { wrong: RULES_LEFT, made: true };
    clearGuestToken();
    return { wrong: null, made: true };
  } catch {
    return { wrong: NO_NETWORK, made };
  }
}
