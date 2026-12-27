import { isDeepStrictEqual } from 'node:util';
import { eq, sql } from 'drizzle-orm';
import { type AskInput, type Profile, type ProfileInput, refuse, type Result, type Rules } from '@/contract';
import { type Db, db } from '@/db/client';
import { cart, profile, user } from '@/db/schema';
import type { AnswerLanguage } from '@/contract/policy';
import { addRules, mergeAsked, parseAllergies, readAsk, rulesInForce, splitRules } from '@/domain/guard';

export const PROFILE_MISSING = refuse('PROFILE_MISSING', 'Set your city, diet and allergens in the profile first.');

export async function loadProfile(userId: string, tx: Db = db): Promise<Profile | undefined> {
  const [row] = await tx.select().from(profile).where(eq(profile.user_id, userId));
  if (!row) return undefined;
  const { city, diet, allergens, unlabelled_allergies, budget, address } = row;
  return { city, diet, allergens, unlabelled_allergies, budget, address };
}

/** `auto` when nobody has chosen. */
export const languageOfUser = async (userId: string): Promise<AnswerLanguage> => (
  (await db.select({ language: user.language }).from(user).where(eq(user.id, userId)))[0]?.language ?? 'auto'
);
export async function saveLanguage(userId: string, language: AnswerLanguage): Promise<void> {
  await db.update(user).set({ language }).where(eq(user.id, userId));
}

const askedOnCart = async (userId: string) => splitRules((await db.select({ asked: cart.asked_for }).from(cart).where(eq(cart.user_id, userId)))[0]?.asked ?? null).asked;

/** The stored profile, and beside it what holds for the order in the cart. */
export async function showProfile(userId: string): Promise<Result<{ profile: Profile; rules: Rules }>> {
  const own = await loadProfile(userId);
  return own ? { ok: true, profile: own, rules: rulesInForce(own, await askedOnCart(userId)) } : PROFILE_MISSING;
}

/** The rules that hold for this user now: profile, rules on the cart, and what this call asks for. Stores nothing. */
export async function loadRules(userId: string, input: AskInput = {}): Promise<Profile | undefined> {
  const own = await loadProfile(userId);
  return own && addRules(own, mergeAsked(await askedOnCart(userId), readAsk(input)));
}

export const saveProfile = async (userId: string, input: ProfileInput): Promise<Profile> => (await writeProfile(userId, input))!;
/** Saves only over the profile that was read. Null when another tab has changed it since: nothing is stored then. */
export const saveProfileOver = (read: Profile, userId: string, input: ProfileInput) => writeProfile(userId, input, read);

async function writeProfile(userId: string, input: ProfileInput, read?: Profile): Promise<Profile | null> {
  const { city, diet, budget, address } = input;
  const saved: Profile = { city, diet, budget, address, ...parseAllergies(input.allergens) };
  return db.transaction(async (tx) => {
    // Raises the version of the cart, so every older confirmation id stops working, also when the change is undone later.
    // The update locks the cart row like an order does. A user without a cart row has no confirmation either.
    await tx.update(cart).set({ version: sql`${cart.version} + 1` }).where(eq(cart.user_id, userId));
    if (read) {
      await tx.select({ id: profile.user_id }).from(profile).where(eq(profile.user_id, userId)).for('update');
      if (!isDeepStrictEqual(await loadProfile(userId, tx), read)) return null;
    }
    await tx.insert(profile).values({ user_id: userId, ...saved })
      .onConflictDoUpdate({ target: profile.user_id, set: saved });
    return saved;
  });
}
