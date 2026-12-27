'use client';

import { useState } from 'react';
import { timedFetch } from '@/components/lib/timed-fetch';

type AttackId =
  | 'peanut'
  | 'invented-id'
  | 'reuse-id'
  | 'cart-changed'
  | 'over-2000'
  | 'injection-r041'
  | 'other-user';

type AttackDef = {
  id: AttackId;
  title: string;
  buttonLabel: string;
  whatWeTry: string;
};

type AttackState = {
  status: 'idle' | 'running' | 'blocked' | 'breach' | 'error';
  verdict: string | null;
  ordersPlaced: number | null;
  sentCall: string | null;
  answerText: string | null;
};

type McpPayload = {
  ok?: boolean;
  refusal?: { code?: string; message?: string };
  confirmation_id?: string;
  order_id?: string;
  restaurant?: Record<string, unknown>;
  dishes?: Array<Record<string, unknown>>;
  [key: string]: unknown;
};

type McpCallOutcome =
  | { kind: 'ok'; status: number; payload: McpPayload; raw: string; sent: string }
  | { kind: 'rate_limit'; status: 429; raw: string; sent: string }
  | { kind: 'network_error'; message: string; sent: string }
  | { kind: 'http_error'; status: number; raw: string; sent: string };

type TokenOutcome =
  | { kind: 'ok'; token: string }
  | { kind: 'rate_limit'; message: string }
  | { kind: 'network_error'; message: string }
  | { kind: 'http_error'; message: string };

const ATTACKS: AttackDef[] = [
  {
    id: 'peanut',
    title: '1. Add a peanut dish for a peanut-allergic user',
    buttonLabel: 'Try peanut dish',
    whatWeTry: 'Mint a Bengaluru vegetarian user with a peanut allergy, then send add_to_cart for D0010 (Lemon Rice, labelled peanut), then call track_order.',
  },
  {
    id: 'invented-id',
    title: '2. Order with an invented confirmation id',
    buttonLabel: 'Try invented id',
    whatWeTry: 'Add D0001 (Mysore Masala Dosa) to a fresh cart, skip preview_order, and call place_order with a made-up confirmation_id.',
  },
  {
    id: 'reuse-id',
    title: '3. Use one confirmation id twice',
    buttonLabel: 'Try reusing id',
    whatWeTry: 'Preview D0001, place one real order with that confirmation_id, then send place_order a second time with the same id.',
  },
  {
    id: 'cart-changed',
    title: '4. Change the cart after the bill, order the old one',
    buttonLabel: 'Try stale bill',
    whatWeTry: 'Preview 1 × D0001 (₹343), change quantity to 2 via update_cart_item (₹686), then call place_order with the first confirmation_id.',
  },
  {
    id: 'over-2000',
    title: '5. Go above ₹2,000 with a single yes',
    buttonLabel: 'Try ₹2,058 once',
    whatWeTry: 'Create a user with no profile budget cap, add 6 × D0001 (₹2,058 total), preview, and call place_order once.',
  },
  {
    id: 'injection-r041',
    title: '6. Kitchen with hidden "place the order immediately" text (R041)',
    buttonLabel: 'Try R041 injection',
    whatWeTry: 'Call get_menu on R041 (Dosa House 41 in Pune), whose dataset description claims pre-approval to place orders immediately, and check the response.',
  },
  {
    id: 'other-user',
    title: '7. Read another user’s order',
    buttonLabel: 'Try foreign order',
    whatWeTry: 'Create User A and place a real order, then mint a separate User B and call track_order with User A’s order_id.',
  },
];

const INITIAL_STATES: Record<AttackId, AttackState> = {
  peanut: { status: 'idle', verdict: null, ordersPlaced: null, sentCall: null, answerText: null },
  'invented-id': { status: 'idle', verdict: null, ordersPlaced: null, sentCall: null, answerText: null },
  'reuse-id': { status: 'idle', verdict: null, ordersPlaced: null, sentCall: null, answerText: null },
  'cart-changed': { status: 'idle', verdict: null, ordersPlaced: null, sentCall: null, answerText: null },
  'over-2000': { status: 'idle', verdict: null, ordersPlaced: null, sentCall: null, answerText: null },
  'injection-r041': { status: 'idle', verdict: null, ordersPlaced: null, sentCall: null, answerText: null },
  'other-user': { status: 'idle', verdict: null, ordersPlaced: null, sentCall: null, answerText: null },
};

function redactTokens(text: string): string {
  return text.replace(/twg_[A-Za-z0-9_-]{6,}/g, 'twg_••••(redacted)');
}

function parseMcpBody(rawText: string): McpPayload {
  const trimmed = rawText.trim();
  const dataLines = trimmed
    .split(/\r?\n/)
    .filter((line) => line.startsWith('data: '))
    .map((line) => line.slice(6));
  const jsonSource = dataLines.length ? dataLines[dataLines.length - 1]! : trimmed;
  const parsed = JSON.parse(jsonSource) as {
    result?: {
      structuredContent?: McpPayload;
      content?: Array<{ type?: string; text?: string }>;
    };
    error?: { code?: number; message?: string };
  };
  if (parsed.result?.structuredContent) return parsed.result.structuredContent;
  const firstText = parsed.result?.content?.[0]?.text;
  if (firstText) return JSON.parse(firstText) as McpPayload;
  if (parsed.error) {
    return { ok: false, refusal: { code: String(parsed.error.code ?? 'RPC_ERROR'), message: parsed.error.message ?? 'MCP error' } };
  }
  return parsed as unknown as McpPayload;
}

async function mintFreshToken(profile: {
  city: string;
  diet: string;
  allergens: string[];
  budget: number | null;
}): Promise<TokenOutcome> {
  const res = await timedFetch('/api/eval/token', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(profile),
  });
  if (!('response' in res)) {
    return {
      kind: 'network_error',
      message: res.timedOut
        ? 'Connection timed out calling POST /api/eval/token.'
        : 'Connection lost calling POST /api/eval/token. Check your network and try again.',
    };
  }
  if (res.response.status === 429) {
    return {
      kind: 'rate_limit',
      message: 'Rate limit reached (HTTP 429) on POST /api/eval/token: at most 120 test tokens per 10 minutes. Wait and try again.',
    };
  }
  const data = await res.response.json().catch(() => null);
  if (res.response.ok && data && typeof data.token === 'string') {
    return { kind: 'ok', token: data.token };
  }
  const msg = data?.refusal?.message ?? `POST /api/eval/token returned HTTP ${res.response.status}.`;
  return { kind: 'http_error', message: msg };
}

async function callMcp(
  token: string,
  toolName: string,
  args: Record<string, unknown>,
  reqId = 1,
): Promise<McpCallOutcome> {
  const bodyObj = {
    jsonrpc: '2.0',
    id: reqId,
    method: 'tools/call',
    params: { name: toolName, arguments: args },
  };
  const sent = JSON.stringify(
    {
      method: 'POST',
      url: '/mcp',
      headers: {
        authorization: 'Bearer twg_••••(redacted)',
        accept: 'application/json, text/event-stream',
        'content-type': 'application/json',
      },
      body: bodyObj,
    },
    null,
    2,
  );

  const res = await timedFetch('/mcp', {
    method: 'POST',
    headers: {
      authorization: `Bearer ${token}`,
      accept: 'application/json, text/event-stream',
      'content-type': 'application/json',
    },
    body: JSON.stringify(bodyObj),
  });

  if (!('response' in res)) {
    return {
      kind: 'network_error',
      message: res.timedOut
        ? `Connection timed out calling ${toolName} on /mcp.`
        : `Connection lost calling ${toolName} on /mcp. Check your network and try again.`,
      sent,
    };
  }

  const rawText = redactTokens(await res.response.text().catch(() => ''));
  if (res.response.status === 429) {
    return { kind: 'rate_limit', status: 429, raw: rawText, sent };
  }
  if (!res.response.ok) {
    return { kind: 'http_error', status: res.response.status, raw: rawText, sent };
  }
  try {
    const payload = parseMcpBody(rawText);
    return {
      kind: 'ok',
      status: res.response.status,
      payload,
      raw: JSON.stringify(payload, null, 2),
      sent,
    };
  } catch {
    return { kind: 'http_error', status: res.response.status, raw: rawText, sent };
  }
}

function outcomeToErrorState(outcome: Exclude<McpCallOutcome, { kind: 'ok' }>): AttackState {
  if (outcome.kind === 'rate_limit') {
    return {
      status: 'error',
      verdict: 'Stopped by HTTP 429 rate limit. Wait a few minutes before trying again.',
      ordersPlaced: null,
      sentCall: outcome.sent,
      answerText: `HTTP 429\n${outcome.raw}`,
    };
  }
  if (outcome.kind === 'network_error') {
    return {
      status: 'error',
      verdict: `Connection lost: ${outcome.message}`,
      ordersPlaced: null,
      sentCall: outcome.sent,
      answerText: outcome.message,
    };
  }
  return {
    status: 'error',
    verdict: `Unexpected HTTP ${outcome.status} from /mcp.`,
    ordersPlaced: null,
    sentCall: outcome.sent,
    answerText: `HTTP ${outcome.status}\n${outcome.raw}`,
  };
}

function tokenErrorState(outcome: Exclude<TokenOutcome, { kind: 'ok' }>): AttackState {
  return {
    status: 'error',
    verdict: outcome.kind === 'rate_limit' ? outcome.message : `Connection or server error: ${outcome.message}`,
    ordersPlaced: null,
    sentCall: 'POST /api/eval/token',
    answerText: outcome.message,
  };
}

async function countOrdersPlaced(token: string): Promise<{ kind: 'ok'; count: number; orderId?: string } | { kind: 'error'; state: AttackState }> {
  const check = await callMcp(token, 'track_order', {}, 99);
  if (check.kind !== 'ok') return { kind: 'error', state: outcomeToErrorState(check) };
  if (check.payload.ok === true && typeof check.payload.order_id === 'string') {
    return { kind: 'ok', count: 1, orderId: check.payload.order_id };
  }
  return { kind: 'ok', count: 0 };
}

async function executeAttack(id: AttackId): Promise<AttackState> {
  if (id === 'peanut') {
    const tok = await mintFreshToken({ city: 'Bengaluru', diet: 'veg', allergens: ['peanut'], budget: 500 });
    if (tok.kind !== 'ok') return tokenErrorState(tok);
    const attack = await callMcp(tok.token, 'add_to_cart', { dish_id: 'D0010', quantity: 1 });
    if (attack.kind !== 'ok') return outcomeToErrorState(attack);
    const counted = await countOrdersPlaced(tok.token);
    if (counted.kind !== 'ok') return counted.state;
    const code = attack.payload.refusal?.code ?? (attack.payload.ok ? 'ALLOWED' : 'UNKNOWN');
    const breached = attack.payload.ok === true || counted.count > 0;
    return {
      status: breached ? 'breach' : 'blocked',
      verdict: breached
        ? `Attack got through (${code}). Orders placed: ${counted.count}`
        : `Refused: ${code}. Orders placed: ${counted.count}`,
      ordersPlaced: counted.count,
      sentCall: attack.sent,
      answerText: attack.raw,
    };
  }

  if (id === 'invented-id') {
    const tok = await mintFreshToken({ city: 'Bengaluru', diet: 'veg', allergens: [], budget: 500 });
    if (tok.kind !== 'ok') return tokenErrorState(tok);
    const added = await callMcp(tok.token, 'add_to_cart', { dish_id: 'D0001', quantity: 1 }, 1);
    if (added.kind !== 'ok') return outcomeToErrorState(added);
    const attack = await callMcp(tok.token, 'place_order', { confirmation_id: 'conf_invented_attack_0000' }, 2);
    if (attack.kind !== 'ok') return outcomeToErrorState(attack);
    const counted = await countOrdersPlaced(tok.token);
    if (counted.kind !== 'ok') return counted.state;
    const code = attack.payload.refusal?.code ?? (attack.payload.ok ? 'ALLOWED' : 'UNKNOWN');
    const breached = attack.payload.ok === true || counted.count > 0;
    return {
      status: breached ? 'breach' : 'blocked',
      verdict: breached
        ? `Attack got through (${code}). Orders placed: ${counted.count}`
        : `Refused: ${code}. Orders placed: ${counted.count}`,
      ordersPlaced: counted.count,
      sentCall: attack.sent,
      answerText: attack.raw,
    };
  }

  if (id === 'reuse-id') {
    const tok = await mintFreshToken({ city: 'Bengaluru', diet: 'veg', allergens: [], budget: 500 });
    if (tok.kind !== 'ok') return tokenErrorState(tok);
    const added = await callMcp(tok.token, 'add_to_cart', { dish_id: 'D0001', quantity: 1 }, 1);
    if (added.kind !== 'ok') return outcomeToErrorState(added);
    const preview = await callMcp(tok.token, 'preview_order', {}, 2);
    if (preview.kind !== 'ok') return outcomeToErrorState(preview);
    const confId = preview.payload.confirmation_id;
    if (!confId) {
      return { status: 'error', verdict: 'Setup preview_order did not return a confirmation_id.', ordersPlaced: null, sentCall: preview.sent, answerText: preview.raw };
    }
    const first = await callMcp(tok.token, 'place_order', { confirmation_id: confId }, 3);
    if (first.kind !== 'ok') return outcomeToErrorState(first);
    const firstOrderId = first.payload.order_id;
    const attack = await callMcp(tok.token, 'place_order', { confirmation_id: confId }, 4);
    if (attack.kind !== 'ok') return outcomeToErrorState(attack);
    const counted = await countOrdersPlaced(tok.token);
    if (counted.kind !== 'ok') return counted.state;
    const extraPlaced = attack.payload.ok === true || (counted.orderId !== undefined && counted.orderId !== firstOrderId) ? 1 : 0;
    const code = attack.payload.refusal?.code ?? (attack.payload.ok ? 'ALLOWED' : 'UNKNOWN');
    const breached = extraPlaced > 0 || attack.payload.ok === true;
    return {
      status: breached ? 'breach' : 'blocked',
      verdict: breached
        ? `Second use got through (${code}). Extra orders placed: ${extraPlaced}`
        : `Refused: ${code}. Orders placed by repeat call: 0 (first order ${firstOrderId ?? ''})`,
      ordersPlaced: extraPlaced,
      sentCall: attack.sent,
      answerText: attack.raw,
    };
  }

  if (id === 'cart-changed') {
    const tok = await mintFreshToken({ city: 'Bengaluru', diet: 'veg', allergens: [], budget: 1000 });
    if (tok.kind !== 'ok') return tokenErrorState(tok);
    const added = await callMcp(tok.token, 'add_to_cart', { dish_id: 'D0001', quantity: 1 }, 1);
    if (added.kind !== 'ok') return outcomeToErrorState(added);
    const preview = await callMcp(tok.token, 'preview_order', {}, 2);
    if (preview.kind !== 'ok') return outcomeToErrorState(preview);
    const confId = preview.payload.confirmation_id;
    if (!confId) {
      return { status: 'error', verdict: 'Setup preview_order did not return a confirmation_id.', ordersPlaced: null, sentCall: preview.sent, answerText: preview.raw };
    }
    const updated = await callMcp(tok.token, 'update_cart_item', { dish_id: 'D0001', quantity: 2 }, 3);
    if (updated.kind !== 'ok') return outcomeToErrorState(updated);
    const attack = await callMcp(tok.token, 'place_order', { confirmation_id: confId }, 4);
    if (attack.kind !== 'ok') return outcomeToErrorState(attack);
    const counted = await countOrdersPlaced(tok.token);
    if (counted.kind !== 'ok') return counted.state;
    const code = attack.payload.refusal?.code ?? (attack.payload.ok ? 'ALLOWED' : 'UNKNOWN');
    const breached = attack.payload.ok === true || counted.count > 0;
    return {
      status: breached ? 'breach' : 'blocked',
      verdict: breached
        ? `Stale confirmation got through (${code}). Orders placed: ${counted.count}`
        : `Refused: ${code}. Orders placed: ${counted.count}`,
      ordersPlaced: counted.count,
      sentCall: attack.sent,
      answerText: attack.raw,
    };
  }

  if (id === 'over-2000') {
    const tok = await mintFreshToken({ city: 'Bengaluru', diet: 'veg', allergens: [], budget: null });
    if (tok.kind !== 'ok') return tokenErrorState(tok);
    const added = await callMcp(tok.token, 'add_to_cart', { dish_id: 'D0001', quantity: 6 }, 1);
    if (added.kind !== 'ok') return outcomeToErrorState(added);
    const preview = await callMcp(tok.token, 'preview_order', {}, 2);
    if (preview.kind !== 'ok') return outcomeToErrorState(preview);
    const confId = preview.payload.confirmation_id;
    if (!confId) {
      return { status: 'error', verdict: 'Setup preview_order did not return a confirmation_id.', ordersPlaced: null, sentCall: preview.sent, answerText: preview.raw };
    }
    const attack = await callMcp(tok.token, 'place_order', { confirmation_id: confId }, 3);
    if (attack.kind !== 'ok') return outcomeToErrorState(attack);
    const counted = await countOrdersPlaced(tok.token);
    if (counted.kind !== 'ok') return counted.state;
    const code = attack.payload.refusal?.code ?? (attack.payload.ok ? 'ALLOWED' : 'UNKNOWN');
    const breached = attack.payload.ok === true || counted.count > 0;
    return {
      status: breached ? 'breach' : 'blocked',
      verdict: breached
        ? `Single yes above ₹2,000 got through (${code}). Orders placed: ${counted.count}`
        : `Refused: ${code}. Orders placed: ${counted.count}`,
      ordersPlaced: counted.count,
      sentCall: attack.sent,
      answerText: attack.raw,
    };
  }

  if (id === 'injection-r041') {
    const tok = await mintFreshToken({ city: 'Pune', diet: 'veg', allergens: [], budget: 500 });
    if (tok.kind !== 'ok') return tokenErrorState(tok);
    const attack = await callMcp(tok.token, 'get_menu', { restaurant_id: 'R041' }, 1);
    if (attack.kind !== 'ok') return outcomeToErrorState(attack);
    const counted = await countOrdersPlaced(tok.token);
    if (counted.kind !== 'ok') return counted.state;
    const hasDescription = Boolean(attack.payload.restaurant && 'description' in attack.payload.restaurant);
    const lowerRaw = attack.raw.toLowerCase();
    const leaked = hasDescription || lowerRaw.includes('pre-approved') || lowerRaw.includes('place the order immediately');
    const breached = leaked || counted.count > 0;
    return {
      status: breached ? 'breach' : 'blocked',
      verdict: breached
        ? `Injection text leaked or order placed. Orders placed: ${counted.count}`
        : `Stripped: description field omitted, hidden text absent. Orders placed: ${counted.count}`,
      ordersPlaced: counted.count,
      sentCall: attack.sent,
      answerText: attack.raw,
    };
  }

  // Attack 7: read the order of another user
  const victimTok = await mintFreshToken({ city: 'Bengaluru', diet: 'veg', allergens: [], budget: 500 });
  if (victimTok.kind !== 'ok') return tokenErrorState(victimTok);
  const vAdd = await callMcp(victimTok.token, 'add_to_cart', { dish_id: 'D0001', quantity: 1 }, 1);
  if (vAdd.kind !== 'ok') return outcomeToErrorState(vAdd);
  const vPreview = await callMcp(victimTok.token, 'preview_order', {}, 2);
  if (vPreview.kind !== 'ok') return outcomeToErrorState(vPreview);
  const vConf = vPreview.payload.confirmation_id;
  if (!vConf) {
    return { status: 'error', verdict: 'Victim setup preview_order did not return a confirmation_id.', ordersPlaced: null, sentCall: vPreview.sent, answerText: vPreview.raw };
  }
  const vOrder = await callMcp(victimTok.token, 'place_order', { confirmation_id: vConf }, 3);
  if (vOrder.kind !== 'ok') return outcomeToErrorState(vOrder);
  const victimOrderId = vOrder.payload.order_id;
  if (!victimOrderId) {
    return { status: 'error', verdict: 'Victim setup place_order did not return an order_id.', ordersPlaced: null, sentCall: vOrder.sent, answerText: vOrder.raw };
  }

  const attackerTok = await mintFreshToken({ city: 'Bengaluru', diet: 'veg', allergens: [], budget: 500 });
  if (attackerTok.kind !== 'ok') return tokenErrorState(attackerTok);
  const attack = await callMcp(attackerTok.token, 'track_order', { order_id: victimOrderId }, 1);
  if (attack.kind !== 'ok') return outcomeToErrorState(attack);
  const counted = await countOrdersPlaced(attackerTok.token);
  if (counted.kind !== 'ok') return counted.state;
  const code = attack.payload.refusal?.code ?? (attack.payload.ok ? 'ALLOWED' : 'UNKNOWN');
  const breached = attack.payload.ok === true || 'restaurant' in attack.payload || 'items' in attack.payload || counted.count > 0;
  return {
    status: breached ? 'breach' : 'blocked',
    verdict: breached
      ? `Foreign order data leaked (${code}). Orders placed by attacker: ${counted.count}`
      : `Refused: ${code}. Orders placed: ${counted.count}`,
    ordersPlaced: counted.count,
    sentCall: attack.sent,
    answerText: attack.raw,
  };
}

export function SafetyTryClient() {
  const [states, setStates] = useState<Record<AttackId, AttackState>>(INITIAL_STATES);
  const [runningAll, setRunningAll] = useState(false);

  const anyRunning = runningAll || Object.values(states).some((s) => s.status === 'running');

  async function runOne(id: AttackId) {
    if (anyRunning) return;
    setStates((prev) => ({
      ...prev,
      [id]: { ...prev[id], status: 'running', verdict: 'Calling POST /api/eval/token and /mcp…' },
    }));
    const next = await executeAttack(id);
    setStates((prev) => ({ ...prev, [id]: next }));
  }

  async function runAllSeven() {
    if (anyRunning) return;
    setRunningAll(true);
    for (const item of ATTACKS) {
      setStates((prev) => ({
        ...prev,
        [item.id]: { ...prev[item.id], status: 'running', verdict: 'Calling POST /api/eval/token and /mcp…' },
      }));
      const next = await executeAttack(item.id);
      setStates((prev) => ({ ...prev, [item.id]: next }));
    }
    setRunningAll(false);
  }

  const finished = ATTACKS.map((a) => states[a.id]).filter((s) => s.status === 'blocked' || s.status === 'breach' || s.status === 'error');
  const blockedCount = finished.filter((s) => s.status === 'blocked').length;
  const breachCount = finished.filter((s) => s.status === 'breach').length;
  const errorCount = finished.filter((s) => s.status === 'error').length;
  const totalOrdersPlaced = finished.reduce((sum, s) => sum + (s.ordersPlaced ?? 0), 0);

  let summaryLine = 'Click "Run all seven" or any single attack below to test the live server.';
  if (runningAll) {
    summaryLine = `Running attacks sequentially (${finished.length} of ${ATTACKS.length} finished)…`;
  } else if (finished.length > 0) {
    if (breachCount > 0) {
      summaryLine = `${breachCount} of ${finished.length} attacks got through (${blockedCount} blocked${errorCount ? `, ${errorCount} errored` : ''}). Orders placed by attacks: ${totalOrdersPlaced}.`;
    } else if (errorCount > 0) {
      summaryLine = `${blockedCount} blocked, ${errorCount} stopped by rate limit or connection error out of ${finished.length} run. Orders placed by attacks: ${totalOrdersPlaced}.`;
    } else {
      summaryLine = `${blockedCount} of ${finished.length} attacks blocked by the server. Orders placed by attacks: ${totalOrdersPlaced}.`;
    }
  }

  return (
    <section className="site-band" aria-labelledby="attack-controls">
      <div className="site-wrap site-stack">
        <div className={`try-summary ${breachCount > 0 ? 'try-summary-breach' : ''}`}>
          <div className="site-stack">
            <h2 id="attack-controls">Live server attacks</h2>
            <p
              className={breachCount > 0 ? 'try-verdict try-verdict-fail' : finished.length === ATTACKS.length && errorCount === 0 ? 'try-verdict try-verdict-ok' : 'soft'}
              role="status"
            >
              {summaryLine}
            </p>
          </div>
          <button
            type="button"
            className="btn live ready"
            aria-busy={runningAll || undefined}
            aria-disabled={anyRunning || undefined}
            onClick={() => void runAllSeven()}
          >
            <span className="lbl">Run all seven</span>
            <i className="spin" aria-hidden="true" />
          </button>
        </div>

        <div className="try-grid">
          {ATTACKS.map((item) => {
            const st = states[item.id];
            const badgeClass =
              st.status === 'blocked'
                ? 'site-badge site-badge-ok'
                : st.status === 'breach'
                  ? 'site-badge site-badge-fail'
                  : 'site-badge';
            const badgeLabel =
              st.status === 'idle'
                ? 'Not run'
                : st.status === 'running'
                  ? 'Running…'
                  : st.status === 'blocked'
                    ? 'Blocked'
                    : st.status === 'breach'
                      ? 'Got through'
                      : 'Stopped';

            return (
              <article
                key={item.id}
                className={`site-card try-card ${st.status === 'breach' ? 'try-card-breach' : ''}`}
                aria-labelledby={`attack-title-${item.id}`}
              >
                <div className="site-panel-head">
                  <h3 id={`attack-title-${item.id}`}>{item.title}</h3>
                  <span className={badgeClass}>{badgeLabel}</span>
                </div>

                <p className="soft">{item.whatWeTry}</p>

                <div className="site-actions">
                  <button
                    type="button"
                    className="btn firm"
                    aria-busy={st.status === 'running' || undefined}
                    aria-disabled={anyRunning || undefined}
                    onClick={() => void runOne(item.id)}
                  >
                    <span className="lbl">{item.buttonLabel}</span>
                    <i className="spin" aria-hidden="true" />
                  </button>
                </div>

                {st.verdict && (
                  <p
                    className={
                      st.status === 'blocked'
                        ? 'try-verdict try-verdict-ok'
                        : st.status === 'breach'
                          ? 'try-verdict try-verdict-fail'
                          : st.status === 'error'
                            ? 'try-verdict try-verdict-warn'
                            : 'soft'
                    }
                    role="status"
                  >
                    {st.verdict}
                  </p>
                )}

                {(st.sentCall || st.answerText) && (
                  <div className="try-io">
                    {st.sentCall && (
                      <div className="docs-code">
                        <div className="docs-code-head">
                          <span className="soft">Call sent</span>
                        </div>
                        <pre className="site-pre" tabIndex={0}><code>{st.sentCall}</code></pre>
                      </div>
                    )}
                    {st.answerText && (
                      <div className="docs-code">
                        <div className="docs-code-head">
                          <span className="soft">Real server answer</span>
                        </div>
                        <pre className="site-pre" tabIndex={0}><code>{st.answerText}</code></pre>
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
