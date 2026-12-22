import { searchInputSchema } from '@/contract';
import { search } from '@/server/catalog';
import { checked, userRoute } from '@/server/http';

const TEXT = ['city', 'query', 'cuisine', 'diet'];

/** A query string holds only text, so "300" and "true" become a number and a boolean here. */
function readQuery(params: URLSearchParams): Record<string, unknown> {
  return Object.fromEntries([...params].map(([key, value]) => {
    if (TEXT.includes(key)) return [key, value];
    if (key === 'exclude_allergens') return [key, value.split(',').filter((word) => word.trim())];
    if (value === 'true' || value === 'false') return [key, value === 'true'];
    return [key, value.trim() === '' ? value : Number(value)];
  }));
}

export const GET = userRoute((userId, request) => (
  checked(searchInputSchema, readQuery(new URL(request.url).searchParams), (input) => search(userId, input))
));
