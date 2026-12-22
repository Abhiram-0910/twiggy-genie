import { expect } from 'vitest';
import * as cart from '@/app/api/cart/route';
import { POST as token } from '@/app/api/eval/token/route';
import * as orders from '@/app/api/orders/route';
import { POST as preview } from '@/app/api/orders/preview/route';
import * as profile from '@/app/api/profile/route';
import type { ProfileInput } from '@/contract';

const ROUTES = {
  '/api/cart': cart,
  '/api/orders': orders,
  '/api/orders/preview': { POST: preview },
  '/api/profile': profile,
  '/api/eval/token': { POST: token },
};

export const INITIAL_PROFILE: ProfileInput = {
  city: 'Bengaluru', diet: 'nonveg', allergens: [], budget: 2_000, address: null,
};

function request(path: keyof typeof ROUTES, method: string, bearer?: string, data?: object) {
  const headers: Record<string, string> = {};
  if (bearer) headers.authorization = `Bearer ${bearer}`;
  if (data) headers['content-type'] = 'application/json';
  return new Request(`http://localhost${path}`, { method, headers, body: data ? JSON.stringify(data) : undefined });
}

export async function reviewUser(input: Partial<Omit<ProfileInput, 'address'>> = {}) {
  const { city, diet, allergens, budget } = INITIAL_PROFILE;
  const issued = await token(request('/api/eval/token', 'POST', undefined, { city, diet, allergens, budget, ...input }));
  expect(issued.status).toBe(200);
  const { token: bearer } = await issued.json() as { token: string };
  if (!bearer) throw new Error('Eval route did not issue a token');
  return async <P extends keyof typeof ROUTES, M extends keyof (typeof ROUTES)[P] & string>(
    path: P, method: M, data?: object,
  ) => {
    const handler = ROUTES[path][method] as (req: Request, ctx: { params: Promise<unknown> }) => Promise<Response>;
    const res = await handler(request(path, method, bearer, data), { params: Promise.resolve({}) });
    return { status: res.status, body: await res.json() };
  };
}
