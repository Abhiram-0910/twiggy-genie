import { addInputSchema, updateInputSchema } from '@/contract';
import { addToCart, updateCartItem, viewCart } from '@/server/cart';
import { checked, readJson, userRoute } from '@/server/http';

export const GET = userRoute(viewCart);

export const POST = userRoute(async (userId, request) => (
  checked(addInputSchema, await readJson(request), (input) => addToCart(userId, input))
));

export const PATCH = userRoute(async (userId, request) => (
  checked(updateInputSchema, await readJson(request), (input) => updateCartItem(userId, input))
));
