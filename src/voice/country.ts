/**
 * Google allows only its paid services for people in the European Economic Area, Switzerland and the United Kingdom
 * (terms of the Gemini API, read on 25 Dec 2026). Åland and the French overseas regions have codes of their own and belong to the EU.
 */
const NO_FREE_GOOGLE = new Set((
  'AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE '
  + 'AX GF GP MF MQ RE YT IS LI NO CH GB'
).split(' '));

/** True when nothing of this visitor may go to the free tier of Google. Vercel sets the header and overwrites one from outside; a local run has none. */
export function noFreeGoogle(request: Request): boolean {
  const country = request.headers.get('x-vercel-ip-country')?.toUpperCase();
  return country ? NO_FREE_GOOGLE.has(country) : Boolean(process.env.VERCEL);
}
