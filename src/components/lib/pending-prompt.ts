'use client';

/** The request typed on the home page waits here until the chat page sends it, once. */
const PROMPT_KEY = 'twiggy_pending_prompt';
const SPOKEN_KEY = 'twiggy_pending_spoken';

export function savePendingPrompt(text: string, spoken: boolean) {
  try {
    window.sessionStorage.setItem(PROMPT_KEY, text);
    window.sessionStorage.setItem(SPOKEN_KEY, spoken ? '1' : '');
  } catch {
    // Without storage the chat page opens with its own box, still filled with the example.
  }
}

export function takePendingPrompt(): { text: string; spoken: boolean } | null {
  try {
    const text = window.sessionStorage.getItem(PROMPT_KEY)?.trim();
    const spoken = window.sessionStorage.getItem(SPOKEN_KEY) === '1';
    window.sessionStorage.removeItem(PROMPT_KEY);
    window.sessionStorage.removeItem(SPOKEN_KEY);
    return text ? { text, spoken } : null;
  } catch {
    return null;
  }
}
