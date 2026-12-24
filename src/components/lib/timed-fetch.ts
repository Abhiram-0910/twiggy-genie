export const REQUEST_TIMEOUT_MS = 12_000;

/** Runs fetch with a hard timeout so a stalled connection never hangs past 12 seconds, also when it stalls in the middle of the answer. */
export async function timedFetch(
  input: RequestInfo | URL,
  init: RequestInit = {},
  timeoutMs = REQUEST_TIMEOUT_MS,
): Promise<{ response: Response; timedOut: false } | { error: unknown; timedOut: boolean }> {
  const controller = new AbortController();
  let timedOut = false;
  const external = init.signal;
  const onAbort = () => controller.abort();
  if (external) {
    if (external.aborted) controller.abort();
    else external.addEventListener('abort', onAbort, { once: true });
  }
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, Math.max(1, timeoutMs));
  try {
    const response = await fetch(input, { ...init, signal: controller.signal });
    await response.clone().arrayBuffer();
    return { response, timedOut: false };
  } catch (error) {
    return { error, timedOut };
  } finally {
    clearTimeout(timer);
    external?.removeEventListener('abort', onAbort);
  }
}
