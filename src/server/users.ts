import { eq } from 'drizzle-orm';
import { type Profile, type ProfileInput, refuse } from '@/contract';
import { type Db, db } from '@/db/client';
import { profile } from '@/db/schema';
import { parseAllergies } from '@/domain/guard';

export const PROFILE_MISSING = refuse('PROFILE_MISSING', 'Set your city, diet and allergens in the profile first.');

export async function loadProfile(userId: string, tx: Db = db): Promise<Profile | undefined> {
  const [row] = await tx.select().from(profile).where(eq(profile.user_id, userId));
  if (!row) return undefined;
  const { city, diet, allergens, unlabelled_allergies, budget, address } = row;
  return { city, diet, allergens, unlabelled_allergies, budget, address };
}

export async function saveProfile(userId: string, input: ProfileInput): Promise<Profile> {
  const { city, diet, budget, address } = input;
  const saved: Profile = { city, diet, budget, address, ...parseAllergies(input.allergens) };
  await db.insert(profile).values({ user_id: userId, ...saved })
    .onConflictDoUpdate({ target: profile.user_id, set: saved });
  return saved;
}
