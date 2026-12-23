'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import { MAX_MESSAGE_CHARS } from '@/contract';
import { createGuestToken, fetchCart } from './lib/api';
import { authClient, clearGuestToken, setGuestToken } from './lib/auth-client';
import { DEFAULT_CHAT_PROMPT } from './lib/parse-request';
import { savePendingPrompt } from './lib/pending-prompt';
import { useHasGuest } from './lib/use-guest';
import { useVoice } from './lib/use-voice';

/** The request box of the home page. It opens a guest session when there is none, then the chat sends the request. */
export function AskBox() {
  const router = useRouter();
  const { data: session, isPending } = authClient.useSession();
  const hasGuest = useHasGuest();
  const [prompt, setPrompt] = useState(DEFAULT_CHAT_PROMPT);
  const [spoken, setSpoken] = useState(false);
  const [askReplace, setAskReplace] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const voice = useVoice({
    onTranscript: (heard) => {
      setPrompt(heard);
      setSpoken(true);
    },
  });
  const name = session?.user?.name || session?.user?.email;

  function openChat() {
    voice.cancelListening();
    savePendingPrompt(prompt.trim(), spoken);
    router.push('/chat');
    router.refresh();
  }

  async function startFreshGuest() {
    setBusy(true);
    setError(null);
    const result = await createGuestToken({ city: 'Bengaluru', diet: 'nonveg', allergens: [], budget: 500 });
    if (!result.ok) {
      setError(result.refusal.message);
      setBusy(false);
      return;
    }
    clearGuestToken();
    setGuestToken(result.token);
    openChat();
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    if (!prompt.trim()) {
      setError('Tell Genie what you would like to eat first.');
      return;
    }
    setBusy(true);
    setError(null);
    const signedIn = Boolean(isPending ? (await authClient.getSession().catch(() => null))?.data?.user : session?.user);
    if (signedIn) return openChat();
    if (!hasGuest) return startFreshGuest();
    const cart = await fetchCart();
    if (cart.ok && cart.item_count === 0) return openChat();
    if (!cart.ok && cart.refusal.code === 'UNAUTHENTICATED') return startFreshGuest();
    setAskReplace(true);
    setBusy(false);
  }

  return (
    <>
      <form onSubmit={handleSubmit} className="ask">
        <label htmlFor="home-prompt">What are you hungry for?</label>
        <textarea
          id="home-prompt"
          rows={2}
          maxLength={MAX_MESSAGE_CHARS}
          value={prompt}
          onChange={(e) => {
            setPrompt(e.target.value);
            if (!e.target.value.trim()) setSpoken(false);
          }}
        />
        <div className="ask-row">
          <button type="submit" disabled={busy} aria-busy={busy} className="btn-primary">
            {busy ? 'Opening…' : 'Ask Genie'}
          </button>
          {voice.hasInput && (
            <button
              type="button"
              aria-pressed={voice.listening}
              onClick={voice.listening ? voice.stopListening : voice.startListening}
              className="btn-quiet"
            >
              {voice.listening ? 'Listening' : 'Speak'}
            </button>
          )}
          <span>{name ? `Signed in as ${name}. Your profile sets the rules.` : 'No account needed. Bengaluru, ₹500 budget.'}</span>
        </div>
        {voice.notice && <p role="status" className="text-sm font-semibold">{voice.notice}</p>}
      </form>

      {askReplace && (
        <div role="alertdialog" aria-labelledby="replace-session-title" className="ask ask-note">
          <p id="replace-session-title" className="font-semibold">Replace your active session?</p>
          <p>There is still food in your cart from before. A new session starts with an empty one.</p>
          <div className="ask-row">
            <button type="button" disabled={busy} onClick={() => void startFreshGuest()} className="btn-quiet">Yes, start fresh</button>
            <Link href="/chat" onClick={() => savePendingPrompt(prompt.trim(), spoken)} className="btn-quiet">Keep current session</Link>
            <button type="button" disabled={busy} onClick={() => setAskReplace(false)} className="link-btn">Cancel</button>
          </div>
        </div>
      )}
      {error && <p role="alert" className="ask ask-note font-semibold">{error}</p>}
    </>
  );
}
