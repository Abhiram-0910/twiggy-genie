import type { Profile } from '@/contract';
import { authClient, clearGuestToken, clearSignedOut } from '@/components/lib/auth-client';

type Input = { email: string; password: string; name?: string };
const NO_NETWORK = 'I cannot reach the server. Check your connection and try again.';

/** The rules of a guest go with them into the new account. Sent with the new cookie, before the guest token goes. */
async function takeRulesAlong({ city, diet, allergens, unlabelled_allergies, budget, address }: Profile): Promise<boolean> {
  const sent = await fetch('/api/profile', {
    method: 'PUT', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ city, diet, allergens: [...allergens, ...unlabelled_allergies], budget, address }),
  }).catch(() => null);
  return sent?.ok ?? false;
}

export type Entered = { wrong: string | null; made: boolean };
const RULES_LEFT = 'Your account is ready, but your rules did not come with you yet. Press the button again, I keep them until then.';

/** Logs in, or signs up when there is a name. `made`: the account exists, so another try only takes the rules along. */
export async function enterAccount({ email, password, name }: Input, guest: Profile | null, made = false): Promise<Entered> {
  try {
    const { error } = made ? { error: null } : name ? await authClient.signUp.email({ name, email, password }) : await authClient.signIn.email({ email, password });
    if (error) {
      if (error.status === 429) return { wrong: 'That were many tries. Wait a minute, then try again.', made: false };
      return { wrong: error.message ?? (error.status ? 'That did not work. Check your email and password.' : NO_NETWORK), made: false };
    }
    // The guest stays signed in here until the rules have arrived, so an allergy is never lost.
    if (name && guest && !(await takeRulesAlong(guest))) return { wrong: RULES_LEFT, made: true };
    clearSignedOut();
    clearGuestToken();
    return { wrong: null, made: true };
  } catch {
    return { wrong: NO_NETWORK, made };
  }
}
