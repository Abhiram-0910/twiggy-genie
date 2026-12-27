import { isLocal } from '@/db/client';

/** Where a link in a mail or in the answer of a tool leads. Never taken from a request, because a visitor writes the headers of his own. */
export const homeUrl = () => process.env.BETTER_AUTH_URL?.replace(/\/+$/, '') || (isLocal ? `http://localhost:${process.env.PORT || 3000}` : '');
