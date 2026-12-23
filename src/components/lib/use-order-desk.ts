'use client';

import { useCallback, useEffect, useState } from 'react';
import type {
  AskInput,
  Cart,
  HostGroup,
  Menu,
  Order,
  Preview,
  PreviewInput,
  Profile,
  Refusal,
  SearchResult,
  Suggestions,
} from '@/contract';
import type { ToolStep } from '@/components/ToolStepTrace';
import {
  addToCart,
  cancelOrder,
  endHostGroup,
  fetchCart,
  fetchHostGroup,
  fetchMenu,
  fetchProfile,
  fetchSuggestions,
  placeOrder,
  previewOrder,
  removeGroupFriend,
  searchRestaurants,
  startHostGroup,
  trackOrder,
  updateCartItem,
} from './api';
import { DEFAULT_CHAT_PROMPT, mergeRules, parseChatSearch } from './parse-request';

const ACTIVE_ORDER_STATUSES = new Set(['PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY']);
const GROUP_LINK_STORAGE_KEY = 'twiggy_host_group_link';

/** The end time says which link this is: a newer link of the same group has another one. */
type GroupLink = { token: string; expires_at: string };

function readStoredGroupLink(): GroupLink | null {
  if (typeof window === 'undefined') return null;
  try {
    return JSON.parse(window.sessionStorage.getItem(GROUP_LINK_STORAGE_KEY) ?? 'null') as GroupLink | null;
  } catch {
    return null;
  }
}

function storeGroupLink(link: GroupLink) {
  try {
    window.sessionStorage.setItem(GROUP_LINK_STORAGE_KEY, JSON.stringify(link));
  } catch {
    // Ignore storage errors.
  }
}

const linesOf = (items: Cart['items']) => items.map(({ name, quantity }) => `${name}:${quantity}`).sort().join();

export function useOrderDesk() {
  const [prompt, setPrompt] = useState(DEFAULT_CHAT_PROMPT);
  const [submittedPrompt, setSubmittedPrompt] = useState<string | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [cart, setCart] = useState<Cart | null>(null);
  const [cartLoading, setCartLoading] = useState(true);
  const [cartError, setCartError] = useState<Refusal | null>(null);

  const [suggestions, setSuggestions] = useState<Suggestions | null>(null);
  const [hostGroup, setHostGroup] = useState<HostGroup | null>(null);
  const [groupLink, setGroupLink] = useState<GroupLink | null>(readStoredGroupLink);
  const [groupBusy, setGroupBusy] = useState(false);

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

  const [maxTotal, setMaxTotalState] = useState('');
  const [maxEta, setMaxEtaState] = useState('');
  const [previewing, setPreviewing] = useState(false);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [placing, setPlacing] = useState(false);
  const [secondQuestion, setSecondQuestion] = useState<Refusal | null>(null);
  const [placedOrder, setPlacedOrder] = useState<Order | null>(null);
  const [cancellingOrder, setCancellingOrder] = useState(false);
  /** Diet and foods named in a manual search. They end with the order, as on the server. */
  const [ownRules, setRules] = useState<AskInput>({});
  /** The same from the chat with Genie. They hold for the whole conversation, because its dishes stay clickable. */
  const [chatRules, setChatRules] = useState<AskInput>({});
  /** Sent with search, add and preview; the server keeps them on the cart. */
  const rules = mergeRules(chatRules, ownRules);

  const clearPreview = useCallback(() => {
    setPreview(null);
    setSecondQuestion(null);
  }, []);

  const pushStep = useCallback((step: ToolStep) => {
    setSteps((prev) => {
      const idx = prev.findIndex((s) => s.id === step.id);
      if (idx === -1) return [...prev, step];
      const next = [...prev];
      next[idx] = step;
      return next;
    });
  }, []);

  const refreshSuggestions = useCallback(async () => {
    const res = await fetchSuggestions();
    if (res.ok) setSuggestions(res);
  }, []);

  const refreshHostGroup = useCallback(async () => {
    const res = await fetchHostGroup();
    if (res.ok) setHostGroup(res.group);
  }, []);

  const retryCart = useCallback(async () => {
    setCartLoading(true);
    const cartRes = await fetchCart();
    setCartLoading(false);
    if (cartRes.ok) {
      setCart(cartRes);
      setCartError(null);
    } else {
      setCartError(cartRes.refusal);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([fetchProfile(), fetchCart(), fetchSuggestions(), fetchHostGroup()]).then(
      ([profRes, cartRes, sugRes, grpRes]) => {
        if (!active) return;
        if (profRes.ok) setProfile(profRes.profile);
        else setRefusal(profRes.refusal);
        if (cartRes.ok) {
          setCart(cartRes);
          setCartError(null);
        } else {
          setCartError(cartRes.refusal);
        }
        if (sugRes.ok) setSuggestions(sugRes);
        if (grpRes.ok) setHostGroup(grpRes.group);
        setCartLoading(false);
      },
    );
    return () => { active = false; };
  }, []);

  const hasOpenGroup = Boolean(hostGroup);
  useEffect(() => {
    if (!hasOpenGroup) return;
    let stopped = false;
    const poll = () => {
      if (stopped || document.visibilityState !== 'visible') return;
      void Promise.all([fetchHostGroup(), fetchCart()]).then(([grpRes, cartRes]) => {
        if (stopped) return;
        if (grpRes.ok) setHostGroup(grpRes.group);
        if (cartRes.ok) {
          setCart(cartRes);
          setCartError(null);
        }
      });
    };
    const timer = setInterval(poll, 5000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') poll();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [hasOpenGroup]);

  const placedOrderId = placedOrder?.order_id ?? null;
  const placedOrderActive = placedOrder ? ACTIVE_ORDER_STATUSES.has(placedOrder.status) : false;

  useEffect(() => {
    if (!placedOrderId || !placedOrderActive) return;
    let stopped = false;
    const timer = setInterval(() => {
      void trackOrder(placedOrderId).then((res) => {
        if (res.ok && !stopped) setPlacedOrder((now) => (now?.order_id === res.order_id ? res : now));
      });
    }, 5000);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [placedOrderId, placedOrderActive]);

  function setMaxTotal(value: string) {
    setMaxTotalState(value);
    setPreview(null);
    setSecondQuestion(null);
  }

  function setMaxEta(value: string) {
    setMaxEtaState(value);
    setPreview(null);
    setSecondQuestion(null);
  }

  function cancelSecondQuestion() {
    setSecondQuestion(null);
    setPreview(null);
  }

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
    if (parsed.input.max_price !== undefined) setMaxTotalState(String(parsed.input.max_price));
    if (parsed.input.max_eta_minutes !== undefined) setMaxEtaState(String(parsed.input.max_eta_minutes));

    const allRules = mergeRules(rules, parsed.input);
    setRules(mergeRules(ownRules, parsed.input));

    const stepId = `search-${Date.now()}`;
    pushStep({ id: stepId, tool: 'search_restaurants', args: parsed.summary, status: 'running', summary: 'Searching…' });
    setSearching(true);
    const res = await searchRestaurants({ ...parsed.input, ...allRules });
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
    const res = await addToCart({ dish_id: dishId, quantity: 1, replace_cart: replaceCart, ...rules });
    setAddingDishId(null);
    setReplacingCart(false);

    if (!res.ok) {
      setPendingDishId(res.refusal.code === 'OTHER_RESTAURANT_IN_CART' ? dishId : null);
      setRefusal(res.refusal);
      pushStep({ id: stepId, tool: 'add_to_cart', args: dishId, status: 'refused', summary: res.refusal.code });
      return;
    }
    setPendingDishId(null);
    setPlacedOrder(null);
    setCartError(null);
    setCart(res);
    if (hostGroup) void refreshHostGroup();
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
    setPlacedOrder(null);
    setCartError(null);
    setCart(res);
    if (!res.items.length) setRules({});
    if (hostGroup) void refreshHostGroup();
    pushStep({ id: stepId, tool: 'update_cart_item', args: `${dishId} -> ${quantity}`, status: 'ok', summary: `Total ₹${res.total}` });
  }

  async function startGroup() {
    setGroupBusy(true);
    setRefusal(null);
    const res = await startHostGroup();
    setGroupBusy(false);
    if (!res.ok) {
      setRefusal(res.refusal);
      return;
    }
    setHostGroup(res.group);
    const link = { token: res.link_token, expires_at: res.group.expires_at };
    setGroupLink(link);
    storeGroupLink(link);
  }

  async function endGroup() {
    setGroupBusy(true);
    setRefusal(null);
    const res = await endHostGroup();
    setGroupBusy(false);
    if (!res.ok) {
      setRefusal(res.refusal);
      return;
    }
    setHostGroup(null);
    clearPreview();
    void retryCart();
  }

  async function removeFriend(friendNumber: number) {
    setGroupBusy(true);
    setRefusal(null);
    const res = await removeGroupFriend(friendNumber);
    setGroupBusy(false);
    if (!res.ok) {
      setRefusal(res.refusal);
      return;
    }
    setHostGroup(res.group);
    clearPreview();
    void retryCart();
  }

  async function runPreview() {
    setRefusal(null);
    setSecondQuestion(null);

    const trimmedTotal = maxTotal.trim();
    const trimmedEta = maxEta.trim();
    if (trimmedTotal) {
      const parsedTotal = Number(trimmedTotal);
      if (!Number.isFinite(parsedTotal) || parsedTotal <= 0) {
        setRefusal({ code: 'INVALID_INPUT', message: 'Max rupees must be above 0, or leave it blank.' });
        return;
      }
    }
    if (trimmedEta) {
      const parsedEta = Number(trimmedEta);
      if (!Number.isFinite(parsedEta) || parsedEta <= 0) {
        setRefusal({ code: 'INVALID_INPUT', message: 'Max minutes must be above 0, or leave it blank.' });
        return;
      }
    }

    const stepId = `preview-${Date.now()}`;
    setPreviewing(true);
    setPlacedOrder(null);
    const input: Partial<PreviewInput> = { ...rules };
    if (trimmedTotal) input.max_total = Number(trimmedTotal);
    if (trimmedEta) input.max_eta_minutes = Number(trimmedEta);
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
    if (hostGroup) void retryCart(); // the bill may already hold a change of a friend that the cart here does not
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
      return null;
    }
    setSecondQuestion(null);
    setPreview(null);
    setPlacedOrder(res);
    setRules({});
    setHostGroup(null);
    setCartError(null);
    setCart({ restaurant: null, items: [], item_count: 0, total: 0 });
    void refreshSuggestions();
    pushStep({ id: stepId, tool: 'place_order', args: res.order_id, status: 'ok', summary: `Order ${res.order_id} placed` });
    return res;
  }

  async function cancelPlacedOrder(orderId: string) {
    setCancellingOrder(true);
    setRefusal(null);
    const res = await cancelOrder(orderId);
    setCancellingOrder(false);
    if (!res.ok) {
      setRefusal(res.refusal);
      return;
    }
    setPlacedOrder(res);
    void refreshSuggestions();
  }

  const setCartFromStream = useCallback((nextCart: Cart) => {
    setCart(nextCart);
    setCartError(null);
    setCartLoading(false);
    clearPreview();
    if (!nextCart.items.length) {
      setRules({});
      void refreshHostGroup(); // empty after an order, or the host took the last dish out and the group is still open
    }
  }, [clearPreview, refreshHostGroup]);

  const hearChatRules = useCallback((asked: AskInput) => setChatRules((before) => mergeRules(before, asked)), []);
  const forgetChatRules = useCallback(() => setChatRules({}), []);

  const syncAfterDrop = useCallback(async () => {
    const cartRes = await fetchCart();
    if (cartRes.ok) {
      setCart(cartRes);
      setCartError(null);
      return cartRes;
    }
    setCartError(cartRes.refusal);
    return null;
  }, []);

  // The server refuses a yes after a friend's change, so a bill that no longer matches the cart must not offer one.
  const previewOutdated = Boolean(hostGroup && preview && cart && linesOf(preview.receipt.items) !== linesOf(cart.items));

  return {
    prompt, setPrompt, submittedPrompt, profile, cart, cartLoading, cartError, retryCart,
    suggestions, refreshSuggestions, hostGroup, groupLinkToken: groupLink?.expires_at === hostGroup?.expires_at ? groupLink?.token : null, groupBusy, refreshHostGroup, startGroup, endGroup, removeFriend,
    setCartFromStream, syncAfterDrop, clearPreview, hearChatRules, forgetChatRules,
    searching, searchResult, activeMenu, setActiveMenu, menuLoadingId,
    steps, refusal, pendingDishId, addingDishId, updatingDishId, replacingCart,
    maxTotal, setMaxTotal, maxEta, setMaxEta, previewing, preview: previewOutdated ? null : preview, previewOutdated, placing,
    secondQuestion, cancelSecondQuestion, placedOrder, cancellingOrder, cancelPlacedOrder, rules,
    submitSearch, openMenu, addDish, updateQty, runPreview, confirmOrder,
  };
}
