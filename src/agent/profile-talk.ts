import { isDeepStrictEqual } from 'node:util';
import { type Cart, type ChatQuestion, CITIES, type Profile, profileInputSchema } from '@/contract';
import { type Freed, freedBy, parseAllergies } from '@/domain/guard';
import { dropRules, updateCartItem, viewCart } from '@/server/cart';
import { catalog } from '@/server/catalog';
import type { AnswerLanguage } from '@/contract/policy';
import { loadProfile, saveProfileOver } from '@/server/users';
import type { MessageInput } from '@/voice/input';
import { isClearNo, isClearYes, isOrderPhrase } from './clear-yes';
import { inDigits } from './quantity';
import type { Language } from './language';
import { type Change, changed, type Field, isLooser, profileWish, valueFor, type Wish } from './profile-wish';
import { changedLines, LANGUAGE_NAMES, profileWords } from './profile-words';
import { isFriendLine } from './describe';
import { type ChatState, textsOf } from './state';

type Input = Pick<MessageInput, 'message' | 'heard'>;
/** What the last answer asked about the profile. The next message answers it, or it is over. */
export type ProfileAsk = {
  /** Saved after a clear yes. */
  change?: Change;
  /** The profile that the question named. When it has changed since, he is asked again with what it says now. */
  about?: Profile;
  /** A word stood beside the change that code does not know, so a value alone does not save it. */
  unsure?: true;
  /** The language of the answers that he chose in the same message. It waits for the same yes. */
  language?: AnswerLanguage;
  /** A value is missing. */
  wants?: Field;
  /** Shall the cart of the old city be emptied? This one, as it stood in the question. */
  empty?: string;
  /** The bill that was open, which comes back after a no. */
  receipt?: ChatState['receipt'];
  /** What the message wished for besides. */
  rest?: Input;
};

export type ProfileTalk = {
  text: string;
  question: ChatQuestion | null;
  ask?: ProfileAsk;
  profile: Profile;
  /** The profile was stored, and with it every bill from before is over. */
  saved: boolean;
  /** Chosen earlier, and now saved with the change. */
  language?: AnswerLanguage;
  /** Foods and a diet that he has taken out, which the rules of this chat may not keep either. */
  freed?: Freed;
  cart?: Cart;
  /** The bill of before, after a no. */
  receipt?: ChatState['receipt'];
  /** The same for the live voice, which must not hear the address of before. */
  aloud?: string;
  /** An address stands in it. No model gets it, so it is not kept in the talk. */
  secret: boolean;
  /** Still to be answered, as a message of its own. */
  rest: Input | null;
};

type Situation = { /** The language that this message chose. */ choice?: AnswerLanguage | null; userId: string; profile: Profile; state: ChatState; input: Input; cart: Cart; language: Language; /** A limit of this order is open, in the chat or on the cart. */ orderLimit: boolean };

const bare = (text: string) => inDigits(text).replace(/[^\p{L}\p{M}\p{N}]/gu, '');
const same = (a: Wish | null, b: Wish | null) => {
  const flat = (wish: Wish | null) => wish && { ...wish, rest: undefined, unsure: undefined, change: wish.change && { ...wish.change, address: wish.change.address && bare(wish.change.address) } };
  return isDeepStrictEqual(flat(a), flat(b));
};
const contents = ({ restaurant, items }: Cart) => JSON.stringify([restaurant?.restaurant_id, ...items.map(({ dish_id, name, quantity }) => [dish_id, name, quantity])]);
/** "All my allergies" are the ones of this moment. One that comes in later is not among them. */
const named = (change: Change, { allergens, unlabelled_allergies }: Profile): Change => (change.remove === 'all' ? { ...change, remove: [...allergens, ...unlabelled_allergies] } : change);
const cityOf = ({ restaurant }: Cart) => catalog.restaurants.find(({ id }) => id === restaurant?.restaurant_id)?.city;
const sorted = (profile: Profile, change: Change): Profile | null => {
  const input = profileInputSchema.safeParse(changed(profile, change));
  return input.success ? { ...input.data, ...parseAllergies(input.data.allergens) } : null;
};

export const askToSave = (profile: Profile, change: Change, language: Language, aloud = false, choice?: AnswerLanguage | null): ChatQuestion | null => {
  const after = sorted(profile, change);
  const words = profileWords(language);
  const changes = after && changedLines(profile, after, language, aloud);
  const lines = changes && [changes, choice && choice !== 'auto' && words.answers(LANGUAGE_NAMES[choice])].filter(Boolean).join(' ');
  return lines ? { kind: 'clarify', question: words.ask(lines), options: words.yes_no } : null;
};

/**
 * Genie changes the profile (D327). The code reads the wish, saves it with the function of the profile page and says what it was and what it is.
 * What lets more through, and whatever was not heard clearly, is asked about first. Null when the message is about something else.
 */
export async function talkOfProfile(situation: Situation): Promise<ProfileTalk | null> {
  const { userId, profile, state, input, cart, language, orderLimit, choice } = situation;
  const words = profileWords(language);
  const texts = textsOf(input.message, input);
  const pending = state.profile_ask;
  const nothing = { question: null, profile, saved: false, secret: pending?.change?.address !== undefined || pending?.wants === 'address', rest: null };

  const askToEmpty = (from: string, city: string): ChatQuestion => ({ kind: 'clarify', question: words.empty(from, city), options: words.yes_no });
  const save = async (change: Change, rest: Input | null, hadBill: boolean): Promise<ProfileTalk | null> => {
    const after = sorted(profile, change)!;
    const now = await saveProfileOver(profile, userId, { ...after, allergens: [...after.allergens, ...after.unlabelled_allergies] });
    // Another tab was faster. The same message is read again over what stands there now.
    if (!now) return talkOfProfile({ ...situation, profile: (await loadProfile(userId))! });
    const freed = freedBy(profile, now);
    if (freed.foods.length || freed.diet) await dropRules(userId, freed);
    const from = cityOf(cart);
    const elsewhere = change.city && from && from !== now.city;
    const told = (aloud: boolean) => [
      words.saved(changedLines(profile, now, language, aloud)),
      (change.city || change.address !== undefined) && now.address?.lat == null && words.measured(now.city), hadBill && words.bill_over,
    ].filter(Boolean).join(' ');
    const question: ChatQuestion | null = elsewhere ? askToEmpty(from, now.city) : null;
    return { ...nothing, text: told(false), aloud: told(true), profile: now, saved: true, secret: change.address !== undefined, freed, question: rest ? null : question, ...(question && !rest && { ask: { empty: contents(cart) } }), rest };
  };
  const ask = (question: ChatQuestion, next: ProfileAsk): ProfileTalk => ({ ...nothing, secret: next.change?.address !== undefined, text: '', question, ask: { ...next, receipt: pending?.receipt ?? state.receipt } });
  const settle = async (wished: Change, sure: boolean, rest: Input | null, waits: AnswerLanguage | null | undefined = choice): Promise<ProfileTalk | null> => {
    const change = named(wished, profile);
    const after = sorted(profile, change);
    if (!after) return askFor(change.address ? 'address' : 'foods', {});
    if (isDeepStrictEqual(after, profile) || !changedLines(profile, after, language)) return { ...nothing, secret: change.address !== undefined, text: words.same, receipt: state.receipt, rest };
    if (sure && !isLooser(profile, after)) return save(change, rest, Boolean(state.receipt ?? pending?.receipt));
    const later = waits && waits !== 'auto' ? waits : null;
    return { ...ask(askToSave(profile, change, language, false, later)!, { change, about: profile, ...(later && { language: later }), ...(rest && { rest }) }), aloud: askToSave(profile, change, language, true, later)!.question };
  };
  function askFor(field: Field, { change, rest, unsure }: { change?: Change; rest?: Input; unsure?: true }): ProfileTalk {
    const question: ChatQuestion = field === 'city' ? { kind: 'clarify', question: words.which_city, options: [...CITIES] }
      : { kind: 'clarify', question: words.which(words.fields[field]), options: field === 'diet' ? Object.values(words.diets) : [] };
    return ask(question, { wants: field, ...(unsure && { unsure }), ...(change && { change }), ...(rest && { rest }) });
  }

  if (pending) {
    const yes = texts.every((text) => isClearYes(text) && !isOrderPhrase(text));
    const no = texts.every(isClearNo);
    if (pending.empty && yes) {
      const from = cityOf(cart);
      if (from === profile.city) return { ...nothing, text: words.cart_fits(from) };
      if (from && contents(cart) !== pending.empty) return { ...nothing, text: '', question: askToEmpty(from, profile.city), ask: { empty: contents(cart) } };
      for (const { dish_id, name } of cart.items) if (!isFriendLine(name)) await updateCartItem(userId, { dish_id, quantity: 0 });
      const now = await viewCart(userId);
      return { ...nothing, text: words.emptied, ...(now.ok && { cart: now }) };
    }
    if (pending.empty && no) return { ...nothing, text: words.not_emptied(cityOf(cart) ?? '') };
    if (pending.change && !pending.wants && yes) {
      if (!isDeepStrictEqual(pending.about, profile)) return settle(pending.change, false, pending.rest ?? null, pending.language);
      const told = await save(pending.change, pending.rest ?? null, Boolean(pending.receipt));
      return told?.saved && pending.language ? { ...told, language: pending.language } : told;
    }
    if ((pending.change || pending.wants) && no) return { ...nothing, text: words.kept, receipt: pending.receipt, rest: pending.rest ?? null };
    if (pending.wants) {
      const values = texts.map((text) => (pending.wants === 'diet' ? dietButton(text) : null) ?? valueFor(pending.wants!, text, profile));
      if (values[0]) return settle({ ...pending.change, ...values[0] }, !pending.unsure && values.every((value) => isDeepStrictEqual(value, values[0])), pending.rest ?? null);
    }
  }
  const [wish = null, ...others] = texts.map((text) => profileWish(text, profile, orderLimit));
  if (!wish || (!wish.change && !wish.wants)) return null;
  const heard = others[0];
  // "The rest" of what was heard is read for rules as well. Without a wish in it, all of it is.
  const rest = wish.rest ? { message: wish.rest, ...(input.heard !== undefined && { heard: heard ? heard.rest : input.heard }) } : null;
  const sure = !wish.unsure && others.every((other) => same(wish, other) && !other?.unsure);
  if (wish.wants) return askFor(wish.wants, { ...(!sure && { unsure: true as const }), ...(wish.change && { change: wish.change }), ...(rest && { rest }) });
  return settle(wish.change!, sure, rest);
}

/** A tap on one of the four diets, in whichever language the question stood. */
function dietButton(text: string): Change | null {
  for (const language of ['English', 'Hinglish', 'Hindi', 'Telugu'] as const) {
    const found = Object.entries(profileWords(language).diets).find(([, name]) => name.toLowerCase() === text.trim().toLowerCase());
    if (found) return { diet: found[0] as Profile['diet'] };
  }
  return null;
}
