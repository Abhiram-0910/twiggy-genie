import type { Profile } from '@/contract';
import { authClient, clearGuestToken } from '@/components/lib/auth-client';

type Input = { email: string; password: string; name?: string };
const NO_NETWORK = 'I cannot reach the server. Check your connection and try again.';

/** The rules of a guest go with them into the new account. Sent with the new cookie, before the guest token goes. */
async function takeRulesAlong({ city, diet, allergens, unlabelled_allergies, budget, address }: Profile) {
  await fetch('/api/profile', {
    method: 'PUT', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ city, diet, allergens: [...allergens, ...unlabelled_allergies], budget, address }),
  });
}

/** Logs in, or signs up when there is a name. Returns what went wrong, or null. */
export async function enterAccount({ email, password, name }: Input, guest: Profile | null): Promise<string | null> {
  try {
    const { error } = name ? await authClient.signUp.email({ name, email, password }) : await authClient.signIn.email({ email, password });
    if (error) {
      if (error.status === 429) return 'That were many tries. Wait a minute, then try again.';
      return error.message ?? (error.status ? 'That did not work. Check your email and password.' : NO_NETWORK);
    }
    if (name && guest) await takeRulesAlong(guest);
    clearGuestToken();
    return null;
  } catch {
    return NO_NETWORK;
  }
}
