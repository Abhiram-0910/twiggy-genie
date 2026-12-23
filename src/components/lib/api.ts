import {
  type AddInput,
  type Cart,
  type FriendGroup,
  type FriendItemInput,
  type HostGroup,
  type JoinInput,
  type Menu,
  type Order,
  type PersonBill,
  type Preview,
  type PreviewInput,
  type Profile,
  type ProfileInput,
  type RestaurantCard,
  type Result,
  type SearchInput,
  type SearchResult,
  type Suggestions,
  type UpdateInput,
  refuse,
} from '@/contract';
import { getGuestToken } from './auth-client';

function buildHeaders(extra?: HeadersInit): Headers {
  const headers = new Headers(extra);
  const guestToken = getGuestToken();
  if (guestToken && !headers.has('authorization')) {
    headers.set('authorization', `Bearer ${guestToken}`);
  }
  return headers;
}

export async function apiFetch<T extends object>(path: string, init: RequestInit = {}): Promise<Result<T>> {
  try {
    const headers = buildHeaders(init.headers);
    if (init.body && !headers.has('content-type')) {
      headers.set('content-type', 'application/json');
    }
    const response = await fetch(path, {
      ...init,
      headers,
      credentials: 'include',
    });
    const data = await response.json().catch(() => null);
    if (data && typeof data === 'object' && 'ok' in data) {
      return data as Result<T>;
    }
    return refuse('TEMPORARY_ERROR', `Unexpected response (${response.status}). Please try again.`);
  } catch {
    return refuse('TEMPORARY_ERROR', 'Could not reach the server. Check that the app is running and try again.');
  }
}

async function bearerFetch<T extends object>(path: string, token: string, init: RequestInit = {}): Promise<Result<T>> {
  try {
    const headers = new Headers(init.headers);
    headers.set('authorization', `Bearer ${token}`);
    if (init.body && !headers.has('content-type')) {
      headers.set('content-type', 'application/json');
    }
    const response = await fetch(path, { ...init, headers });
    const data = await response.json().catch(() => null);
    if (data && typeof data === 'object' && 'ok' in data) {
      return data as Result<T>;
    }
    return refuse('TEMPORARY_ERROR', `Unexpected response (${response.status}). Please try again.`);
  } catch {
    return refuse('TEMPORARY_ERROR', 'Could not reach the server. Check that the app is running and try again.');
  }
}

export const fetchProfile = () => apiFetch<{ profile: Profile }>('/api/profile');

export const saveProfile = (input: ProfileInput) =>
  apiFetch<{ profile: Profile }>('/api/profile', {
    method: 'PUT',
    body: JSON.stringify(input),
  });

export async function createGuestToken(
  input: Omit<ProfileInput, 'address'>,
): Promise<{ ok: true; token: string } | { ok: false; refusal: { code: string; message: string } }> {
  try {
    const response = await fetch('/api/eval/token', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(input),
    });
    const data = await response.json().catch(() => null);
    if (response.ok && data && typeof data.token === 'string') {
      return { ok: true, token: data.token };
    }
    if (data && data.ok === false && data.refusal) {
      return data;
    }
    return refuse('TEMPORARY_ERROR', 'Could not create a guest session right now.');
  } catch {
    return refuse('TEMPORARY_ERROR', 'Could not reach the server to start a guest session.');
  }
}

export const createApiToken = () =>
  apiFetch<{ token: string; expires_at: string }>('/api/tokens', { method: 'POST' });

export const revokeApiTokens = () =>
  apiFetch<{ revoked: number }>('/api/tokens', { method: 'DELETE' });

export function searchRestaurants(input: Partial<SearchInput>) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(input)) {
    if (value !== undefined && value !== '') {
      params.set(key, String(value));
    }
  }
  const qs = params.toString();
  return apiFetch<SearchResult>(`/api/restaurants${qs ? `?${qs}` : ''}`);
}

/** With `chatId` the foods and the diet named in that talk count too. A talk that the server does not know has named none. */
export async function fetchMenu(restaurantId: string, chatId?: string): Promise<Result<Menu>> {
  const path = `/api/restaurants/${encodeURIComponent(restaurantId)}/menu`;
  if (!chatId) return apiFetch<Menu>(path);
  const res = await apiFetch<Menu>(`${path}?chat_id=${encodeURIComponent(chatId)}`);
  return !res.ok && res.refusal.code === 'NOT_FOUND' ? apiFetch<Menu>(path) : res;
}

export const fetchCart = () => apiFetch<Cart>('/api/cart');

export const addToCart = (input: AddInput) =>
  apiFetch<Cart>('/api/cart', { method: 'POST', body: JSON.stringify(input) });

export const updateCartItem = (input: UpdateInput) =>
  apiFetch<Cart>('/api/cart', { method: 'PATCH', body: JSON.stringify(input) });

export const previewOrder = (input: Partial<PreviewInput> = {}) =>
  apiFetch<Preview>('/api/orders/preview', { method: 'POST', body: JSON.stringify(input) });

export const placeOrder = (confirmationId: string) =>
  apiFetch<Order>('/api/orders', { method: 'POST', body: JSON.stringify({ confirmation_id: confirmationId }) });

export const fetchOrders = () => apiFetch<{ orders: Order[] }>('/api/orders');

export const trackOrder = (orderId: string) =>
  apiFetch<Order>(`/api/orders/${encodeURIComponent(orderId)}`);

export const cancelOrder = (orderId: string) =>
  apiFetch<Order>(`/api/orders/${encodeURIComponent(orderId)}/cancel`, { method: 'POST' });

export const fetchOrderBill = (orderId: string) =>
  apiFetch<{ people: PersonBill[] }>(`/api/orders/${encodeURIComponent(orderId)}/bill`);

export const fetchSuggestions = () => apiFetch<Suggestions>('/api/suggestions');

export const fetchHostGroup = () => apiFetch<{ group: HostGroup | null }>('/api/group');

export const startHostGroup = () =>
  apiFetch<{ link_token: string; group: HostGroup }>('/api/group', { method: 'POST' });

export const endHostGroup = () =>
  apiFetch<{ group: null }>('/api/group', { method: 'DELETE' });

export const removeGroupFriend = (friendNumber: number) =>
  apiFetch<{ group: HostGroup }>(`/api/group/friends/${friendNumber}`, { method: 'DELETE' });

export const fetchGroupJoinInfo = (linkToken: string) =>
  bearerFetch<{ restaurant: RestaurantCard; expires_at: string }>('/api/group/join', linkToken);

export const joinGroupByLink = (linkToken: string, input: JoinInput) =>
  bearerFetch<{ friend_key: string; group: FriendGroup }>('/api/group/join', linkToken, {
    method: 'POST',
    body: JSON.stringify(input),
  });

export const fetchFriendGroup = (friendKey: string) =>
  bearerFetch<{ group: FriendGroup }>('/api/group/friend', friendKey);

export const fetchFriendMenu = (friendKey: string) =>
  bearerFetch<Menu>('/api/group/friend/menu', friendKey);

export const setFriendItem = (friendKey: string, input: FriendItemInput) =>
  bearerFetch<{ group: FriendGroup }>('/api/group/friend/items', friendKey, {
    method: 'PUT',
    body: JSON.stringify(input),
  });

export const leaveFriendGroup = (friendKey: string) =>
  bearerFetch<Record<string, never>>('/api/group/friend', friendKey, { method: 'DELETE' });
