'use client';

import { useCallback, useMemo, useState } from 'react';
import type { AskInput, Cart, ChatRules, ChatStep, Diet, Profile, SearchInput } from '@/contract';
import { parseAllergies, stricter } from '@/domain/guard';
import { parseChatSearch } from './parse-request';

type Wishes = Partial<Pick<SearchInput,
  'city' | 'diet' | 'exclude_allergens' | 'max_price' | 'max_eta_minutes' | 'min_spice' | 'max_spice' | 'cuisine'>>;

/** The rules as the server sent them. They win over everything the page worked out itself. */
function fromServer({ city, diet, allergens, unlabelled_allergies, asked_for, limits, budget }: ChatRules): string {
  const avoided = new Set([...allergens, ...unlabelled_allergies, ...(asked_for?.allergens ?? []), ...(asked_for?.unlabelled_allergies ?? [])]);
  const price = limits.max_total ?? limits.max_price;
  return [
    city, diet, avoided.size && `no ${[...avoided].join(', ')}`,
    price !== undefined ? `up to ₹${price}` : budget !== null && `budget ₹${budget}`,
    limits.max_eta_minutes !== undefined && `within ${limits.max_eta_minutes} min`,
  ].filter(Boolean).join(', ');
}

type Known = { profile: Profile | null; rules: AskInput; cart: Cart | null; maxTotal: string; maxEta: string };

/** Before the server has said anything: the profile, with what stands in the message, in the steps and on the cart. */
function fromPage({ profile, rules, cart, maxTotal, maxEta }: Known, wishes: Wishes): string | null {
  if (!profile) return null;
  const diet = [rules.diet, wishes.diet].reduce<Diet>((strictest, next) => (next ? stricter(strictest, next) : strictest), profile.diet);
  const avoided = new Set([
    ...profile.allergens, ...profile.unlabelled_allergies, ...(rules.exclude_allergens ?? []), ...(wishes.exclude_allergens ?? []),
    ...(cart?.asked_for?.allergens ?? []), ...(cart?.asked_for?.unlabelled_allergies ?? []),
  ]);
  const price = wishes.max_price ?? (maxTotal.trim() || undefined);
  const minutes = wishes.max_eta_minutes ?? (maxEta.trim() || undefined);
  return [
    wishes.city ?? profile.city, diet, avoided.size && `no ${[...avoided].join(', ')}`,
    price !== undefined ? `up to ₹${price}` : profile.budget !== null && `budget ₹${profile.budget}`,
    minutes && `within ${minutes} min`,
    wishes.min_spice !== undefined ? `spice ${wishes.min_spice}+` : wishes.max_spice !== undefined && `spice <= ${wishes.max_spice}`,
    wishes.cuisine,
  ].filter(Boolean).join(', ');
}

/** The line "Rules for this order". */
export function useOrderRules(known: Known) {
  const [wishes, setWishes] = useState<Wishes>({});
  const [serverRules, setServerRules] = useState<ChatRules | null>(null);
  const { profile, rules, cart, maxTotal, maxEta } = known;

  const readMessage = useCallback((text: string) => {
    const { diet, exclude_allergens, city, max_price, max_eta_minutes, min_spice, max_spice, cuisine } = parseChatSearch(text).input;
    const foods = exclude_allergens?.length ? parseAllergies(exclude_allergens) : null;
    setWishes((before) => ({
      ...before,
      ...(city && { city }), ...(cuisine && { cuisine }),
      ...(diet && { diet: before.diet ? stricter(before.diet, diet) : diet }),
      ...(foods && { exclude_allergens: [...new Set([...(before.exclude_allergens ?? []), ...foods.allergens, ...foods.unlabelled_allergies])] }),
      ...(max_price !== undefined && { max_price }), ...(max_eta_minutes !== undefined && { max_eta_minutes }),
      ...(min_spice !== undefined && { min_spice }), ...(max_spice !== undefined && { max_spice }),
    }));
  }, []);

  const readStep = useCallback((step: ChatStep) => {
    const { city, cuisine, max_price, max_total, max_eta_minutes, min_spice, max_spice } = step.args as Wishes & { max_total?: number };
    const price = max_total ?? max_price;
    setWishes((before) => ({
      ...before,
      ...(city && { city }), ...(cuisine && { cuisine }),
      ...(typeof price === 'number' && { max_price: price }),
      ...(typeof max_eta_minutes === 'number' && { max_eta_minutes }),
      ...(typeof min_spice === 'number' && { min_spice }), ...(typeof max_spice === 'number' && { max_spice }),
    }));
  }, []);

  /** Limits end with the order. Diet and foods hold for the whole conversation. */
  const endOrder = useCallback(() => {
    setServerRules(null);
    setWishes(({ diet, exclude_allergens }) => ({ ...(diet && { diet }), ...(exclude_allergens && { exclude_allergens }) }));
  }, []);
  const forget = useCallback(() => {
    setServerRules(null);
    setWishes({});
  }, []);

  const headline = useMemo(
    () => (serverRules ? fromServer(serverRules) : fromPage({ profile, rules, cart, maxTotal, maxEta }, wishes)),
    [serverRules, profile, rules, cart, maxTotal, maxEta, wishes],
  );
  return { headline, setServerRules, readMessage, readStep, endOrder, forget };
}
