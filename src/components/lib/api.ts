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
import { REQUEST_TIMEOUT_MS, timedFetch } from './timed-fetch';

function canAutoRetry(path: string, init: RequestInit): boolean {
  const method = (init.method ?? 'GET').toUpperCase();
  if (method !== 'GET') return false;
  if (path === '/api/group') return false;
  return !['/api/orders', '/api/cart', '/api/chat'].some((prefix) => path === prefix || path.startsWith(`${prefix}/`) || path.startsWith(`${prefix}?`));
}

function buildHeaders(extra?: HeadersInit): Headers {
  const headers = new Headers(extra);
  const guestToken = getGuestToken();
  if (guestToken && !headers.has('authorization')) {
    headers.set('authorization', `Bearer ${guestToken}`);
  }
  return headers;
}

async function requestJson<T extends object>(path: string, init: RequestInit, headers: Headers): Promise<Result<T>> {
  const deadline = Date.now() + REQUEST_TIMEOUT_MS;
  const maxAttempts = canAutoRetry(path, init) ? 2 : 1;
  const isRead = (init.method ?? 'GET').toUpperCase() === 'GET';
  // A change may have been made although its answer never came. Once more could do it twice.
  const late = refuse('TEMPORARY_ERROR', isRead ? 'That took too long. Please try again.' : 'That took too long, so I cannot say if it was done. Look first, then try again.');
  const unreached = refuse('TEMPORARY_ERROR', `Could not reach the server. Check your connection${isRead ? '' : ' and look if it was done'}, then try again.`);
  let lastError: Result<T> = unreached;

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const remaining = deadline - Date.now();
    if (remaining <= 0) return late;
    const res = await timedFetch(path, { ...init, headers }, remaining);
    if (!('response' in res)) {
      if (res.timedOut) return late;
      if (init.signal?.aborted) return lastError;
      lastError = unreached;
      continue;
    }
    const data = await res.response.json().catch(() => null);
    if (data && typeof data === 'object' && 'ok' in data) {
      const parsed = data as Result<T>;
      if (parsed.ok || parsed.refusal.code !== 'TEMPORARY_ERROR') return parsed;
      lastError = parsed;
      continue;
    }
    lastError = refuse('TEMPORARY_ERROR', `Unexpected response (${res.response.status}). Please try again.`);
  }
  return lastError;
}

export async function apiFetch<T extends object>(path: string, init: RequestInit = {}): Promise<Result<T>> {
  const headers = buildHeaders(init.headers);
  if (init.body && !headers.has('content-type')) {
    headers.set('content-type', 'application/json');
  }
  return requestJson<T>(path, { ...init, credentials: 'include' }, headers);
}

async function bearerFetch<T extends object>(path: string, token: string, init: RequestInit = {}): Promise<Result<T>> {
  const headers = new Headers(init.headers);
  headers.set('authorization', `Bearer ${token}`);
  if (init.body && !headers.has('content-type')) {
    headers.set('content-type', 'application/json');
  }
  return requestJson<T>(path, init, headers);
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
  const res = await timedFetch('/api/eval/token', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!('response' in res)) {
    return refuse('TEMPORARY_ERROR', res.timedOut ? 'That took too long. Please try again.' : 'Could not reach the server to start a guest session.');
  }
  const data = await res.response.json().catch(() => null);
  if (res.response.ok && data && typeof data.token === 'string') {
    return { ok: true, token: data.token };
  }
  if (data && data.ok === false && data.refusal) {
    return data;
  }
  return refuse('TEMPORARY_ERROR', 'Could not create a guest session right now.');
}

export const createApiToken = () =>
  apiFetch<{ token: string; expires_at: string }>('/api/tokens', { method: 'POST' });

export type ApiKey = { id: string; made_at: string; expires_at: string };
export const fetchApiKeys = () => apiFetch<{ keys: ApiKey[] }>('/api/tokens');
export const endApiKey = (id: string) => apiFetch<{ ended: string }>(`/api/tokens/${encodeURIComponent(id)}`, { method: 'DELETE' });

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

/** Without an answer nobody knows if the order went through, so this never says "try again". */
export async function placeOrder(confirmationId: string): Promise<Result<Order>> {
  const res = await apiFetch<Order>('/api/orders', { method: 'POST', body: JSON.stringify({ confirmation_id: confirmationId }) });
  if (res.ok || res.refusal.code !== 'TEMPORARY_ERROR') return res;
  return refuse('TEMPORARY_ERROR', 'The connection was cut off while I placed the order, so I cannot say if it went through. Check your orders before you try again.');
}

export const fetchOrders = () => apiFetch<{ orders: Order[] }>('/api/orders');

/** The answer to a kitchen that said "can't". */
export const chooseForOrder = (orderId: string, choice: 'cook_as_it_is' | 'cancel') =>
  apiFetch<{ order: Order }>(`/api/orders/${encodeURIComponent(orderId)}/choice`, { method: 'POST', body: JSON.stringify({ choice }) });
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
