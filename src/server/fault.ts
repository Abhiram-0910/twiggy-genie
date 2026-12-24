import { randomUUID } from 'node:crypto';
import { refuse } from '@/contract';

const SORRY = 'Something went wrong on our side. Please try again.';

function classOf(error: Error): string {
  const name = error.name.toLowerCase() === 'error' ? error.constructor.name : error.name;
  return /^\w{1,40}$/.test(name) ? name : 'Error';
}

/** Only codes of a known form: SQLSTATE, a network code of Node, an HTTP status. Any other text could be a value. */
function codeOf(error: Error): string {
  const { code, statusCode } = error as { code?: unknown; statusCode?: unknown };
  if (typeof code === 'string' && /^([0-9A-Z]{5}|E[A-Z_]{2,30})$/.test(code)) return ` ${code}`;
  return Number.isInteger(statusCode) && Number(statusCode) >= 400 && Number(statusCode) <= 599 ? ` HTTP ${statusCode}` : '';
}

/** What may stand in a log: class and code of an error and of what caused it. Never its text, which can hold a query with its values. */
export function kindOf(error: unknown): string {
  const kinds: string[] = [];
  for (let at = error; at instanceof Error && kinds.length < 3; at = at.cause) kinds.push(classOf(at) + codeOf(at));
  return kinds.join(' < ') || 'no error object';
}

/** Logs a failed request and returns its id. The answer to the user carries the same id. */
export function logFault(where: string, error: unknown): string {
  const id = randomUUID().slice(0, 8); // short enough to read out
  console.error(`${where} failed. request=${id} error=${kindOf(error)}`);
  return id;
}

/** For a call that only loads data. Whoever waits longer gets the error with its number and can try again. */
export const LOAD_MS = 12_000;

/** The answer, or an error after so many milliseconds. The work itself goes on, so only for what may be left unfinished. */
export async function inTime<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(reject, ms, Object.assign(new Error('no answer in time'), { code: 'ETIMEDOUT' }));
  });
  try { return await Promise.race([work, late]); } finally { clearTimeout(timer); }
}

export const withRequestId = (text: string, id: string) => `${text} (Request ${id})`;

export const ourFault = (where: string, error: unknown) => refuse('TEMPORARY_ERROR', withRequestId(SORRY, logFault(where, error)));
