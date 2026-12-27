import { apiFetch } from '@/components/lib/api';
import type { Case, CaseInput, Choice, KitchenLink, PromisedOrder } from '@/contract';

export const chooseOrderOption = (orderId: string, choice: Choice) =>
  apiFetch<{ order: PromisedOrder }>(`/api/orders/${encodeURIComponent(orderId)}/choice`, {
    method: 'POST',
    body: JSON.stringify({ choice }),
  });

export const openKitchenLink = (orderId: string) =>
  apiFetch<KitchenLink>(`/api/orders/${encodeURIComponent(orderId)}/kitchen`, {
    method: 'POST',
  });

export const fetchOrderCases = (orderId: string) =>
  apiFetch<{ cases: Case[] }>(`/api/orders/${encodeURIComponent(orderId)}/cases`);

export const createOrderCase = (orderId: string, input: CaseInput) =>
  apiFetch<{ case: Case }>(`/api/orders/${encodeURIComponent(orderId)}/cases`, {
    method: 'POST',
    body: JSON.stringify(input),
  });

export const disagreeCase = (caseId: string) =>
  apiFetch<{ case: Case }>(`/api/cases/${encodeURIComponent(caseId)}/disagree`, {
    method: 'POST',
  });
