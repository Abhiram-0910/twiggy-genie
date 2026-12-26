'use client';

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type PointerEvent } from 'react';
import { readWish, wishLink } from '@/components/lib/wish';
import { Genie } from '@/components/parts/Genie';
import { SAMPLE_WISHES } from '@/content/site/wishes';

function moveLight(event: PointerEvent<HTMLButtonElement>) {
  const box = event.currentTarget.getBoundingClientRect();
  event.currentTarget.style.setProperty('--x', `${event.clientX - box.left}px`);
  event.currentTarget.style.setProperty('--y', `${event.clientY - box.top}px`);
}

/** Real wish box on `/`. Sending hands the text to `/order#wish=...` without storing it in server logs. */
export function HomeWishBox() {
  const [text, setText] = useState('');
  const [hint, setHint] = useState<string | null>(null);
  const areaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    // Preserve legacy links like `/#wish=dosa` by handing them straight to `/order`.
    if (readWish(window.location.hash)) {
      window.location.replace(`/order${window.location.hash}`);
    }
  }, []);

  function go(raw: string) {
    const clean = raw.trim();
    if (!clean) {
      setHint('Write what you want to eat, or pick one of the examples below.');
      areaRef.current?.focus();
      return;
    }
    window.location.assign(wishLink(clean));
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    go(text);
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      go(text);
    }
  }

  const ready = text.trim().length > 0;
  const reads = text.length ? Math.min(1, text.length / 70) : null;

  return (
    <div className="hero-box">
      <div className="hero-genie" aria-hidden="true">
        <Genie reads={reads} happy={ready} />
      </div>
      <form className="site-say" onSubmit={onSubmit} aria-label="Start an order wish">
        <label className="vh" htmlFor="home-wish">What do you want to eat?</label>
        <div className="site-field">
          <textarea
            ref={areaRef}
            id="home-wish"
            name="wish"
            rows={3}
            maxLength={500}
            enterKeyHint="send"
            placeholder="Order something spicy under ₹300 that arrives in 30 minutes, no peanuts, I'm vegetarian"
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              if (hint) setHint(null);
            }}
            onKeyDown={onKeyDown}
          />
          <div className="site-say-bar">
            <span className="soft">Sends your wish to Genie in web chat.</span>
            {text.length > 400 && (
              <span className="site-char-count" aria-live="polite">{text.length} / 500</span>
            )}
            <button
              type="submit"
              className={`btn live ${ready ? 'ready' : ''}`}
              onPointerMove={moveLight}
            >
              <span className="lbl">Ask Genie</span>
            </button>
          </div>
        </div>
        {hint && <p className="site-hint" role="alert">{hint}</p>}
      </form>
      <div className="chips wrap site-samples" aria-label="Example wishes">
        {SAMPLE_WISHES.map((sample) => (
          <button
            key={sample.label}
            type="button"
            className="chip"
            lang={sample.lang}
            aria-pressed={text === sample.wish}
            onClick={() => {
              setText(sample.wish);
              setHint(null);
              areaRef.current?.focus();
            }}
          >
            {sample.label}
          </button>
        ))}
      </div>
    </div>
  );
}
