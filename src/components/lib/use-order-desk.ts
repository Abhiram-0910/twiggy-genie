'use client';

import { useCallback, useEffect, useState } from 'react';
import type { Cart, Menu, Order, Preview, Profile, Refusal, SearchResult } from '@/contract';
import type { ToolStep } from '@/components/ToolStepTrace';
import {
  addToCart,
  fetchCart,
  fetchMenu,
  fetchProfile,
  placeOrder,
  previewOrder,
  searchRestaurants,
  updateCartItem,
} from './api';
import { DEFAULT_CHAT_PROMPT, parseChatSearch } from './parse-request';

export function useOrderDesk() {
  const [prompt, setPrompt] = useState(DEFAULT_CHAT_PROMPT);
  const [submittedPrompt, setSubmittedPrompt] = useState<string | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [cart, setCart] = useState<Cart | null>(null);
  const [cartLoading, setCartLoading] = useState(true);

  const [searching, setSearching] = useState(false);
  const [searchResult, setSearchResult] = useState<SearchResult | null>(null);
  const [activeMenu, setActiveMenu] = useState<Menu | null>(null);
  const [menuLoadingId, setMenuLoadingId] = useState<string | null>(null);

  const [steps, setSteps] = useState<ToolStep[]>([]);
  const [refusal, setRefusal] = useState<Refusal | null>(null);
  const [pendingDishId, setPendingDishId] = useState<string | null>(null);
  const [addingDishId, setAddingDishId] = useState<string | null>(null);
  const [updatingDishId, setUpdatingDishId] = useState<string | null>(null);
  const [replacingCart, setReplacingCart] = useState(false);

  const [maxTotal, setMaxTotal] = useState('');
  const [maxEta, setMaxEta] = useState('');
  const [previewing, setPreviewing] = useState(false);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [placing, setPlacing] = useState(false);
  const [secondQuestion, setSecondQuestion] = useState<Refusal | null>(null);
  const [placedOrder, setPlacedOrder] = useState<Order | null>(null);
  const [allergyWarning, setAllergyWarning] = useState<string | null>(null);

  const pushStep = useCallback((step: ToolStep) => {
    setSteps((prev) => {
      const idx = prev.findIndex((s) => s.id === step.id);
      if (idx === -1) return [...prev, step];
      const next = [...prev];
      next[idx] = step;
      return next;
    });
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([fetchProfile(), fetchCart()]).then(([profRes, cartRes]) => {
      if (!active) return;
      if (profRes.ok) setProfile(profRes.profile);
      else setRefusal(profRes.refusal);
      if (cartRes.ok) setCart(cartRes);
      setCartLoading(false);
    });
    return () => { active = false; };
  }, []);

  async function submitSearch() {
    const trimmed = prompt.trim();
    if (!trimmed) return;

    setSubmittedPrompt(trimmed);
    setRefusal(null);
    setPreview(null);
    setSecondQuestion(null);
    setPlacedOrder(null);
    setActiveMenu(null);

    const parsed = parseChatSearch(trimmed);
    if (parsed.input.max_price && !maxTotal) setMaxTotal(String(parsed.input.max_price));
    if (parsed.input.max_eta_minutes && !maxEta) setMaxEta(String(parsed.input.max_eta_minutes));

    const knownSet = new Set([...(profile?.allergens ?? []), ...(profile?.unlabelled_allergies ?? [])]);
    const missing = parsed.namedAllergies.find((w) => !knownSet.has(w) && !knownSet.has(w.replace(/s$/, '')));
    setAllergyWarning(
      missing ? `You mentioned "${missing}" in this message. Save it in your profile so search and cart checks enforce it.` : null,
    );

    const stepId = `search-${Date.now()}`;
    pushStep({ id: stepId, tool: 'search_restaurants', args: parsed.summary, status: 'running', summary: 'Searching…' });
    setSearching(true);
    const res = await searchRestaurants(parsed.input);
    setSearching(false);

    if (!res.ok) {
      setSearchResult(null);
      setRefusal(res.refusal);
      pushStep({ id: stepId, tool: 'search_restaurants', args: parsed.summary, status: 'refused', summary: res.refusal.code });
      return;
    }
    setSearchResult(res);
    pushStep({
      id: stepId,
      tool: 'search_restaurants',
      args: parsed.summary,
      status: 'ok',
      summary: `${res.fitting_dishes} dishes in ${res.restaurants.length} restaurants`,
    });
  }

  async function openMenu(restaurantId: string) {
    const stepId = `menu-${Date.now()}`;
    setMenuLoadingId(restaurantId);
    setRefusal(null);
    pushStep({ id: stepId, tool: 'get_menu', args: restaurantId, status: 'running', summary: 'Loading menu…' });

    const res = await fetchMenu(restaurantId);
    setMenuLoadingId(null);
    if (!res.ok) {
      setRefusal(res.refusal);
      pushStep({ id: stepId, tool: 'get_menu', args: restaurantId, status: 'refused', summary: res.refusal.code });
      return;
    }
    setActiveMenu(res);
    pushStep({ id: stepId, tool: 'get_menu', args: restaurantId, status: 'ok', summary: `${res.dishes.length} dishes loaded` });
  }

  async function addDish(dishId: string, replaceCart = false) {
    const stepId = `add-${Date.now()}`;
    setRefusal(null);
    setPreview(null);
    setSecondQuestion(null);
    setAddingDishId(dishId);
    if (replaceCart) setReplacingCart(true);

    pushStep({ id: stepId, tool: 'add_to_cart', args: replaceCart ? `${dishId} (replace_cart)` : dishId, status: 'running', summary: 'Checking dish…' });
    const res = await addToCart({ dish_id: dishId, quantity: 1, replace_cart: replaceCart });
    setAddingDishId(null);
    setReplacingCart(false);

    if (!res.ok) {
      setPendingDishId(res.refusal.code === 'OTHER_RESTAURANT_IN_CART' ? dishId : null);
      setRefusal(res.refusal);
      pushStep({ id: stepId, tool: 'add_to_cart', args: dishId, status: 'refused', summary: res.refusal.code });
      return;
    }
    setPendingDishId(null);
    setCart(res);
    pushStep({ id: stepId, tool: 'add_to_cart', args: dishId, status: 'ok', summary: `Cart now ${res.item_count} item(s), ₹${res.total}` });
  }

  async function updateQty(dishId: string, quantity: number) {
    const stepId = `upd-${Date.now()}`;
    setUpdatingDishId(dishId);
    setRefusal(null);
    setPreview(null);
    setSecondQuestion(null);
    const res = await updateCartItem({ dish_id: dishId, quantity });
    setUpdatingDishId(null);
    if (!res.ok) {
      setRefusal(res.refusal);
      pushStep({ id: stepId, tool: 'update_cart_item', args: `${dishId} -> ${quantity}`, status: 'refused', summary: res.refusal.code });
      return;
    }
    setCart(res);
    pushStep({ id: stepId, tool: 'update_cart_item', args: `${dishId} -> ${quantity}`, status: 'ok', summary: `Total ₹${res.total}` });
  }

  async function runPreview() {
    const stepId = `preview-${Date.now()}`;
    setPreviewing(true);
    setRefusal(null);
    setSecondQuestion(null);
    const input: { max_total?: number; max_eta_minutes?: number } = {};
    if (maxTotal.trim() && Number(maxTotal) > 0) input.max_total = Number(maxTotal);
    if (maxEta.trim() && Number(maxEta) > 0) input.max_eta_minutes = Number(maxEta);
    const argsText = [input.max_total ? `max ₹${input.max_total}` : '', input.max_eta_minutes ? `max ${input.max_eta_minutes} min` : ''].filter(Boolean).join(', ') || 'cart rules';

    pushStep({ id: stepId, tool: 'preview_order', args: argsText, status: 'running', summary: 'Checking receipt…' });
    const res = await previewOrder(input);
    setPreviewing(false);

    if (!res.ok) {
      setPreview(null);
      setRefusal(res.refusal);
      pushStep({ id: stepId, tool: 'preview_order', args: argsText, status: 'refused', summary: res.refusal.code });
      return;
    }
    setPreview(res);
    pushStep({ id: stepId, tool: 'preview_order', args: argsText, status: 'ok', summary: `Receipt ready (₹${res.receipt.total})` });
  }

  async function confirmOrder(confirmationId: string) {
    const stepId = `place-${Date.now()}`;
    setPlacing(true);
    setRefusal(null);
    pushStep({ id: stepId, tool: 'place_order', args: `${confirmationId.slice(0, 12)}…`, status: 'running', summary: 'Verifying lock…' });
    const res = await placeOrder(confirmationId);
    setPlacing(false);

    if (!res.ok) {
      if (res.refusal.code === 'SECOND_CONFIRMATION_NEEDED') {
        setSecondQuestion(res.refusal);
        pushStep({ id: stepId, tool: 'place_order', args: `${confirmationId.slice(0, 12)}…`, status: 'refused', summary: 'Second yes needed' });
      } else {
        setRefusal(res.refusal);
        pushStep({ id: stepId, tool: 'place_order', args: `${confirmationId.slice(0, 12)}…`, status: 'refused', summary: res.refusal.code });
      }
      return;
    }
    setSecondQuestion(null);
    setPreview(null);
    setPlacedOrder(res);
    setCart({ restaurant: null, items: [], item_count: 0, total: 0 });
    pushStep({ id: stepId, tool: 'place_order', args: res.order_id, status: 'ok', summary: `Order ${res.order_id} placed` });
  }

  return {
    prompt, setPrompt, submittedPrompt, profile, cart, cartLoading,
    searching, searchResult, activeMenu, setActiveMenu, menuLoadingId,
    steps, refusal, pendingDishId, addingDishId, updatingDishId, replacingCart,
    maxTotal, setMaxTotal, maxEta, setMaxEta, previewing, preview, placing,
    secondQuestion, setSecondQuestion, placedOrder, allergyWarning,
    submitSearch, openMenu, addDish, updateQty, runPreview, confirmOrder,
  };
}
