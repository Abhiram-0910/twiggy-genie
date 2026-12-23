import { searchInputSchema } from '@/contract';
import { checked, userRoute } from '@/server/http';
import { loadRules, PROFILE_MISSING } from '@/server/users';
import { chipsFor } from './chips';

const NUMBERS = ['max_price', 'max_eta_minutes', 'min_spice', 'max_spice'];

export const GET = userRoute((userId, request) => {
  const query = Object.fromEntries([...new URL(request.url).searchParams].map(([key, value]) => (
    [key, key === 'exclude_allergens' ? value.split(',').filter(Boolean) : NUMBERS.includes(key) ? Number(value) : value]
  )));
  return checked(searchInputSchema, query, async (input) => {
    const profile = await loadRules(userId);
    return profile ? { ok: true as const, ...chipsFor(profile, input) } : PROFILE_MISSING;
  });
});
