'use client';

import { useState } from 'react';
import { createGuestToken, saveProfile } from '@/components/lib/api';
import { setGuestToken } from '@/components/lib/auth-client';
import { savePendingPrompt } from '@/components/lib/pending-prompt';
import { refusalWords } from '@/components/lib/refusal-words';
import type { Desk } from '@/components/lib/use-desk';
import type { City, Refusal } from '@/contract';
import { useTheDesk } from './DeskProvider';

/** Until somebody says more: every diet, nothing to avoid, no own budget. */
const FIRST_RULES = { diet: 'nonveg' as const, allergens: [], budget: null };

/** Nobody can search without a city: a new visitor, or an account that was made a moment ago. */
export const needsCity = ({ identity, account }: Pick<Desk, 'identity' | 'account'>) => (
  identity.kind === 'nobody' || account.problem?.code === 'PROFILE_MISSING'
);

/** A tap on a city is enough to start. A visitor becomes a guest; the sentence in the field waits until the page knows them. */
export function useEnter() {
  const { identity, account, draft } = useTheDesk();
  const [entering, setEntering] = useState(false);
  async function enter(city: City): Promise<string | null> {
    setEntering(true);
    const text = draft.text.trim();
    const res = identity.kind === 'user' ? await saveProfile({ ...FIRST_RULES, city, address: null }) : await createGuestToken({ ...FIRST_RULES, city });
    setEntering(false);
    if (!res.ok) return refusalWords(res.refusal as Refusal);
    if ('profile' in res) {
      account.hear(res.profile);
      return null;
    }
    if (text) savePendingPrompt(text, draft.spoken);
    draft.set('');
    setGuestToken(res.token);
    return null;
  }
  return { enter, entering };
}
