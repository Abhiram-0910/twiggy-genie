'use client';

import { useCallback, useEffect, useState } from 'react';
import { timedFetch } from '@/components/lib/timed-fetch';
import { useWords } from '@/components/lib/use-language';
import { clockTime, statusWords } from '@/components/lib/words';
import { Button } from '@/components/parts/Button';
import type { KitchenAnswer, KitchenTicket, Refusal } from '@/contract';

type TicketResult = { ok: true; ticket: KitchenTicket } | { ok: false; refusal: Refusal };

async function callKitchen(token: string, init?: RequestInit): Promise<TicketResult> {
  const headers = new Headers(init?.headers);
  headers.set('authorization', `Kitchen ${token}`);
  if (init?.body && !headers.has('content-type')) {
    headers.set('content-type', 'application/json');
  }
  const res = await timedFetch('/api/kitchen', { ...init, headers });
  if (!('response' in res)) {
    return {
      ok: false,
      refusal: {
        code: 'TEMPORARY_ERROR',
        message: res.timedOut ? 'That took too long. Please try again.' : 'Could not reach the server. Check your connection, then try again.',
      },
    };
  }
  const data = await res.response.json().catch(() => null);
  if (data && typeof data === 'object' && 'ok' in data) return data as TicketResult;
  return { ok: false, refusal: { code: 'TEMPORARY_ERROR', message: 'Something went wrong on our side. Please try again.' } };
}

function secondsLeft(untilIso: string | null, asOfIso: string): number | null {
  if (!untilIso) return null;
  const diff = Math.ceil((Date.parse(untilIso) - Date.parse(asOfIso)) / 1000);
  return diff > 0 ? diff : 0;
}

export function KitchenPage() {
  const t = useWords();
  const [token, setToken] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [ticket, setTicket] = useState<KitchenTicket | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    const readHash = () => {
      const raw = window.location.hash.replace(/^#/, '').trim();
      setToken(raw || null);
      setReady(true);
    };
    readHash();
    window.addEventListener('hashchange', readHash);
    return () => window.removeEventListener('hashchange', readHash);
  }, []);

  const loadTicket = useCallback(async () => {
    if (!token) return;
    const res = await callKitchen(token);
    if (res.ok) {
      setTicket(res.ticket);
      setError(null);
    } else {
      setTicket(null);
      setError(res.refusal.message);
    }
  }, [token]);

  useEffect(() => {
    if (!token) return;
    const init = setTimeout(() => void loadTicket(), 0);
    const interval = setInterval(() => void loadTicket(), 3000);
    return () => {
      clearTimeout(init);
      clearInterval(interval);
    };
  }, [token, loadTicket]);

  async function answerRequest(requestId: string, answer: KitchenAnswer['answer']) {
    if (!token || busyId) return;
    setBusyId(requestId);
    const res = await callKitchen(token, {
      method: 'POST',
      body: JSON.stringify({ request_id: requestId, answer }),
    });
    setBusyId(null);
    if (res.ok) {
      setTicket(res.ticket);
      setError(null);
    } else {
      setError(res.refusal.message);
    }
  }

  const remaining = ticket ? secondsLeft(ticket.waiting_until, ticket.as_of) : null;

  return (
    <div className="kitchen-shell">
      <a className="btn firm skip" href="#kitchen-main">{t('Skip to content')}</a>
      <main id="kitchen-main" className="kitchen-main" tabIndex={-1}>
        <p className="kitchen-demo-banner" role="note">
          {t('Demo: you are playing the kitchen of this one order.')}
        </p>

        {!ready && (
          <div className="kitchen-card">
            <h1 className="big">{t('Kitchen screen')}</h1>
            <p className="soft">{t('One moment.')}</p>
          </div>
        )}

        {ready && !token && (
          <div className="kitchen-card">
            <h1 className="big">{t('Kitchen screen')}</h1>
            <p className="soft">{t('Open a running order and press “Play the kitchen in a second window” to get a kitchen link.')}</p>
          </div>
        )}

        {ready && token && error && !ticket && (
          <div className="kitchen-card" role="alert">
            <h1 className="big">{t('Ticket closed')}</h1>
            <p>{error}</p>
          </div>
        )}

        {ticket && (
          <article className="ticket paper kitchen-ticket" aria-label={t('Kitchen ticket')}>
            <div className="kitchen-ticket-head">
              <div>
                <p className="soft">{clockTime(ticket.placed_at, t)}</p>
                <h1 className="big">{ticket.restaurant_name}</h1>
              </div>
              <span className="kitchen-status-pill" role="status">
                {statusWords(ticket.status, t).word}
              </span>
            </div>

            {ticket.waiting_for === 'kitchen' && (
              <p className="kitchen-wait" role="status">
                {remaining !== null
                  ? t('Answer the requests below ({seconds} s before simulated kitchen answers).', { seconds: remaining })
                  : t('Answer each request below.')}
              </p>
            )}
            {ticket.waiting_for === 'you' && (
              <p className="kitchen-wait" role="status">
                {t('Clock paused: waiting for the customer to cook as it is or cancel.')}
              </p>
            )}

            {error && <p className="f-problem" role="alert">{error}</p>}

            <ul className="kitchen-items">
              {ticket.items.map((item, idx) => (
                <li key={`${item.dish}-${idx}`} className="kitchen-item">
                  <div className="kitchen-dish-title">
                    <b>{item.quantity} × {item.dish}</b>
                  </div>
                  {item.kitchen_requests.length === 0 ? (
                    <p className="soft">{t('No kitchen requests on this dish.')}</p>
                  ) : (
                    <ul className="kitchen-requests">
                      {item.kitchen_requests.map((req) => (
                        <li key={req.id} className="kitchen-req-row">
                          <div className="kitchen-req-copy">
                            <b>{req.text}</b>
                            {req.answer !== 'waiting' && (
                              <span className={`kitchen-answer-tag ${req.answer === 'cannot' ? 'hot' : 'ok'}`}>
                                {req.answer === 'can_do' ? t('Can do') : t('Can’t do')}
                              </span>
                            )}
                          </div>
                          {req.answer === 'waiting' && (
                            <div className="two equal kitchen-req-actions">
                              <Button
                                className="firm"
                                busy={busyId === req.id}
                                disabled={busyId !== null}
                                onClick={() => void answerRequest(req.id, 'can_do')}
                              >
                                {t('Can do')}
                              </Button>
                              <Button
                                busy={busyId === req.id}
                                disabled={busyId !== null}
                                onClick={() => void answerRequest(req.id, 'cannot')}
                              >
                                {t('Can’t')}
                              </Button>
                            </div>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ul>
          </article>
        )}
      </main>
    </div>
  );
}
