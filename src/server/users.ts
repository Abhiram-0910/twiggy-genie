import { eq, sql } from 'drizzle-orm';
import { type AskInput, type Profile, type ProfileInput, refuse } from '@/contract';
import { type Db, db } from '@/db/client';
import { cart, profile } from '@/db/schema';
import { addRules, mergeAsked, parseAllergies, readAsk } from '@/domain/guard';

export const PROFILE_MISSING = refuse('PROFILE_MISSING', 'Set your city, diet and allergens in the profile first.');

export async function loadProfile(userId: string, tx: Db = db): Promise<Profile | undefined> {
  const [row] = await tx.select().from(profile).where(eq(profile.user_id, userId));
  if (!row) return undefined;
  const { city, diet, allergens, unlabelled_allergies, budget, address } = row;
  return { city, diet, allergens, unlabelled_allergies, budget, address };
}

/** The rules that hold for this user now: profile, rules on the cart, and what this call asks for. Stores nothing. */
export async function loadRules(userId: string, input: AskInput = {}): Promise<Profile | undefined> {
  const own = await loadProfile(userId);
  const [row] = await db.select({ asked: cart.asked_for }).from(cart).where(eq(cart.user_id, userId));
  return own && addRules(own, mergeAsked(row?.asked ?? null, readAsk(input)));
}

export async function saveProfile(userId: string, input: ProfileInput): Promise<Profile> {
  const { city, diet, budget, address } = input;
  const saved: Profile = { city, diet, budget, address, ...parseAllergies(input.allergens) };
  await db.transaction(async (tx) => {
    // Raises the version of the cart, so every older confirmation id stops working, also when the change is undone later.
    // The update locks the cart row like an order does. A user without a cart row has no confirmation either.
    await tx.update(cart).set({ version: sql`${cart.version} + 1` }).where(eq(cart.user_id, userId));
    await tx.insert(profile).values({ user_id: userId, ...saved })
      .onConflictDoUpdate({ target: profile.user_id, set: saved });
  });
  return saved;
}
