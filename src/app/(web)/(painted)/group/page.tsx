'use client';

import Link from 'next/link';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import {
  ALLERGENS,
  DIETS,
  type Allergen,
  type Diet,
  type FriendGroup,
  type FriendRules,
  type Menu,
  type Refusal,
  type RestaurantCard,
} from '@/contract';
import { DishCard } from '@/components/DishCard';
import { RefusalBanner } from '@/components/RefusalBanner';
import {
  fetchFriendGroup,
  fetchFriendMenu,
  fetchGroupJoinInfo,
  joinGroupByLink,
  leaveFriendGroup,
  setFriendItem,
} from '@/components/lib/api';

const FRIEND_KEY_STORAGE = 'twiggy_group_friend_key';

/** `link` is the token the friend joined with, so that a link of another group is noticed. */
type Joined = { key: string; link: string };

function readJoined(): Joined | null {
  try {
    return JSON.parse(window.sessionStorage.getItem(FRIEND_KEY_STORAGE) ?? 'null') as Joined | null;
  } catch {
    return null;
  }
}

function storeJoined(joined: Joined | null) {
  try {
    if (joined) window.sessionStorage.setItem(FRIEND_KEY_STORAGE, JSON.stringify(joined));
    else window.sessionStorage.removeItem(FRIEND_KEY_STORAGE);
  } catch {
    // Ignore storage errors.
  }
}

const hashToken = () => window.location.hash.slice(1).trim();

function extractToken(raw: string): string {
  const trimmed = raw.trim();
  const hashIdx = trimmed.indexOf('#');
  if (hashIdx !== -1) return trimmed.slice(hashIdx + 1).trim();
  return trimmed;
}

function formatRules(rules: FriendRules): string {
  const parts: string[] = [rules.diet];
  if (rules.allergens.length > 0) parts.push(`no ${rules.allergens.map((a) => a.replace('_', ' ')).join(', ')}`);
  if (rules.unlabelled_allergies.length > 0) {
    parts.push(`not labelled: ${rules.unlabelled_allergies.join(', ')}`);
  }
  return parts.join(', ');
}

export default function GroupPage() {
  const [linkToken, setLinkToken] = useState<string>('');
  const [manualInput, setManualInput] = useState('');
  const [friendKey, setFriendKey] = useState<string | null>(null);
  /** A group this tab is still in, while the link of another one is open. */
  const [otherGroup, setOtherGroup] = useState<Joined | null>(null);

  const [loading, setLoading] = useState(true);
  const [joinInfo, setJoinInfo] = useState<{ restaurant: RestaurantCard; expires_at: string } | null>(null);
  const [group, setGroup] = useState<FriendGroup | null>(null);
  const [menu, setMenu] = useState<Menu | null>(null);
  const [refusal, setRefusal] = useState<Refusal | null>(null);
  const [endedNotice, setEndedNotice] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [diet, setDiet] = useState<Diet>('veg');
  const [selectedAllergens, setSelectedAllergens] = useState<Allergen[]>([]);
  const [extraAllergies, setExtraAllergies] = useState('');
  const [joining, setJoining] = useState(false);
  const [updatingDishId, setUpdatingDishId] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);

  const forgetGroup = useCallback((notice: string) => {
    storeJoined(null);
    setFriendKey(null);
    setGroup(null);
    setMenu(null);
    setEndedNotice(notice);
  }, []);

  /** True when the link can be joined. */
  const loadLinkPreview = useCallback(async (token: string) => {
    setLinkToken(token);
    setRefusal(null);
    setEndedNotice(null);
    const res = await fetchGroupJoinInfo(token);
    setJoinInfo(res.ok ? { restaurant: res.restaurant, expires_at: res.expires_at } : null);
    if (!res.ok) {
      setRefusal(
        res.refusal.code === 'NOT_FOUND'
          ? { code: 'NOT_FOUND', message: 'This group link has expired, ended, or is invalid.' }
          : res.refusal,
      );
    }
    return res.ok;
  }, []);

  useEffect(() => {
    let active = true;
    async function openAddress() {
      const token = hashToken();
      const joined = readJoined();
      if (joined && (!token || token === joined.link || !(await loadLinkPreview(token)))) {
        if (active) setFriendKey(joined.key); // loaded by the effect below
      } else if (joined) {
        if (active) setOtherGroup(joined);
      } else if (token) {
        await loadLinkPreview(token);
      }
      if (active) setLoading(false);
    }
    void openAddress();
    const onHash = () => {
      setFriendKey(null);
      setGroup(null);
      setMenu(null);
      setLoading(true);
      void openAddress();
    };
    window.addEventListener('hashchange', onHash);
    return () => {
      active = false;
      window.removeEventListener('hashchange', onHash);
    };
  }, [loadLinkPreview]);

  const menuMissing = !menu;
  useEffect(() => {
    if (!friendKey) return;
    let stopped = false;
    const poll = () => {
      if (stopped || document.visibilityState !== 'visible') return;
      void fetchFriendGroup(friendKey).then((res) => {
        if (stopped) return;
        if (res.ok) setGroup(res.group);
        // Only "over" ends it. The key comes once, so a lost connection must not throw it away: the next round asks again.
        else if (res.refusal.code === 'NOT_FOUND') forgetGroup('This group order has ended or been placed.');
      });
      if (menuMissing) {
        void fetchFriendMenu(friendKey).then((res) => {
          if (!stopped && res.ok) setMenu(res);
        });
      }
    };
    poll();
    const timer = setInterval(poll, 5000);
    document.addEventListener('visibilitychange', poll);
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', poll);
    };
  }, [friendKey, menuMissing, forgetGroup]);

  async function handleOpenPastedLink(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const token = extractToken(manualInput);
    if (!token) {
      setRefusal({ code: 'INVALID_INPUT', message: 'Paste a group link or token first.' });
      return;
    }
    window.history.replaceState(null, '', `/group#${token}`);
    setLoading(true);
    await loadLinkPreview(token);
    setLoading(false);
  }

  async function handleJoin(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!linkToken) return;
    const trimmedName = name.trim();
    if (!trimmedName) {
      setRefusal({ code: 'INVALID_INPUT', message: 'Enter your name before joining.' });
      return;
    }
    const extra = extraAllergies.split(',').map((w) => w.trim()).filter(Boolean);
    setJoining(true);
    setRefusal(null);
    const res = await joinGroupByLink(linkToken, {
      name: trimmedName,
      diet,
      allergens: [...selectedAllergens, ...extra],
    });
    setJoining(false);
    if (!res.ok) {
      setRefusal(res.refusal);
      return;
    }
    storeJoined({ key: res.friend_key, link: linkToken });
    setFriendKey(res.friend_key); // the effect above loads the menu
    setGroup(res.group);
    setJoinInfo(null);
    setOtherGroup(null);
  }

  async function handleQuantity(dishId: string, nextQuantity: number) {
    if (!friendKey) return;
    setUpdatingDishId(dishId);
    setRefusal(null);
    const res = await setFriendItem(friendKey, { dish_id: dishId, quantity: nextQuantity });
    setUpdatingDishId(null);
    if (!res.ok) {
      if (res.refusal.code === 'NOT_FOUND' && res.refusal.message.toLowerCase().includes('group')) {
        forgetGroup('This group order has ended or been placed.');
        return;
      }
      setRefusal(res.refusal);
      return;
    }
    setGroup(res.group);
  }

  async function handleLeave() {
    if (!friendKey) return;
    setLeaving(true);
    setRefusal(null);
    const res = await leaveFriendGroup(friendKey);
    setLeaving(false);
    if (!res.ok && res.refusal.code !== 'NOT_FOUND') {
      setRefusal(res.refusal);
      return;
    }
    forgetGroup(res.ok ? 'You left the group order and your dishes were removed.' : 'This group order has ended or been placed.');
  }

  if (loading || (friendKey && !group)) {
    return (
      <div className="container-ledger py-[var(--space-xl)]">
        <h1 className="text-2xl font-bold text-[var(--color-ink)]">Group order</h1>
        <p className="mt-[var(--space-sm)] text-base text-[var(--color-ink-2)]">Loading group details…</p>
      </div>
    );
  }

  if (group) {
    const yourPerson = group.people.find((p) => p.number === group.you);
    const qtyByDish = new Map<string, number>();
    for (const line of yourPerson?.lines ?? []) {
      qtyByDish.set(line.dish_id, line.quantity);
    }
    const expiryTime = new Date(group.expires_at).toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
    });

    return (
      <div className="container-ledger py-[var(--space-md)] sm:py-[var(--space-lg)]">
        <div className="flex flex-wrap items-baseline justify-between gap-[var(--space-sm)] border-b border-[var(--color-rule)] pb-[var(--space-sm)]">
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold text-[var(--color-ink)]">
              Group order at {group.restaurant.name}
            </h1>
            <p className="mt-[var(--space-3xs)] text-xs sm:text-sm text-[var(--color-ink-2)]">
              {group.restaurant.city}, {group.restaurant.cuisine}, open {group.restaurant.open_hours}. Link expires at {expiryTime}.
            </p>
            <p className="mt-[var(--space-3xs)] text-xs sm:text-sm font-semibold text-[var(--color-ink)]" data-testid="friend-rules-line">
              Your rules: {formatRules(group.your_rules)}. To change diet or allergens, leave and join again.
            </p>
          </div>
          <button
            type="button"
            disabled={leaving}
            aria-busy={leaving}
            onClick={() => void handleLeave()}
            className="btn-danger min-h-10 px-[var(--space-sm)] text-sm"
          >
            {leaving ? 'Leaving…' : 'Leave group'}
          </button>
        </div>

        {refusal && (
          <div className="mt-[var(--space-sm)] sticky top-[var(--space-sm)] z-20">
            <RefusalBanner refusal={refusal} />
          </div>
        )}

        <div className="mt-[var(--space-md)] grid grid-cols-1 gap-[var(--space-lg)] lg:grid-cols-12 items-start">
          <section aria-label="Who ordered what" className="lg:col-span-5 lg:order-2 ledger-card p-[var(--space-md)]">
            <div className="flex items-baseline justify-between gap-[var(--space-xs)] border-b border-[var(--color-rule)] pb-[var(--space-xs)]">
              <h2 className="text-lg font-bold text-[var(--color-ink)]">Who ordered what</h2>
              <span className="tabular text-base font-semibold text-[var(--color-ink)]">₹{group.total}</span>
            </div>
            <div className="mt-[var(--space-sm)] flex flex-col gap-[var(--space-sm)]">
              {group.people.map((person) => {
                const isYou = person.number === group.you;
                const displayName = person.number === 0
                  ? 'Host'
                  : (person.name ?? person.label);
                return (
                  <div key={person.number} className="ledger-well p-[var(--space-sm)]">
                    <div className="flex items-baseline justify-between gap-[var(--space-xs)]">
                      <span className="min-w-0 break-words text-sm font-semibold text-[var(--color-ink)]">
                        {displayName}{isYou ? ' (You)' : ''}
                      </span>
                      <span className="tabular shrink-0 text-sm font-semibold text-[var(--color-ink)]">₹{person.total}</span>
                    </div>
                    {person.lines.length === 0 ? (
                      <p className="mt-[var(--space-3xs)] text-xs text-[var(--color-muted)]">No dishes added yet.</p>
                    ) : (
                      <ul className="mt-[var(--space-xs)] divide-y divide-[var(--color-rule)] list-none p-0 m-0 text-sm">
                        {person.lines.map((item, idx) => {
                          const busy = updatingDishId === item.dish_id;
                          return (
                            <li key={`${item.dish_id}-${idx}`} className="py-[var(--space-2xs)] flex flex-col gap-[var(--space-3xs)]">
                              <div className="flex items-baseline justify-between gap-[var(--space-xs)]">
                                <span className="min-w-0 break-words text-[var(--color-ink)]">
                                  <span className="tabular font-semibold">{item.quantity}x</span> {item.name}
                                </span>
                                <span className="tabular shrink-0 font-semibold text-[var(--color-ink)]">₹{item.line_total}</span>
                              </div>
                              {isYou && (
                                <div className="flex items-center gap-[var(--space-xs)]">
                                  <button
                                    type="button"
                                    disabled={busy}
                                    aria-label={`Decrease ${item.name} quantity`}
                                    onClick={() => void handleQuantity(item.dish_id, item.quantity - 1)}
                                    className="btn-quiet min-h-8 px-[var(--space-xs)] text-xs"
                                  >
                                    -
                                  </button>
                                  <span className="tabular text-xs font-semibold min-w-4 text-center">{item.quantity}</span>
                                  <button
                                    type="button"
                                    disabled={busy || item.quantity >= 20}
                                    aria-label={`Increase ${item.name} quantity`}
                                    onClick={() => void handleQuantity(item.dish_id, item.quantity + 1)}
                                    className="btn-quiet min-h-8 px-[var(--space-xs)] text-xs"
                                  >
                                    +
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => void handleQuantity(item.dish_id, 0)}
                                    className="text-xs text-[var(--color-error)] underline underline-offset-2 cursor-pointer bg-transparent border-0 p-0"
                                  >
                                    Remove
                                  </button>
                                </div>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                );
              })}
            </div>
            <p className="mt-[var(--space-sm)] text-xs text-[var(--color-muted)]">
              Only the host previews the combined bill and says yes to place the order.
            </p>
          </section>

          <section aria-label="Group restaurant menu" className="lg:col-span-7 lg:order-1 min-w-0">
            <h2 className="text-lg font-bold text-[var(--color-ink)]">
              Menu checked for your rules ({menu?.dishes.length ?? 0} dishes)
            </h2>
            {menu ? (
              <div className="mt-[var(--space-sm)] grid grid-cols-1 gap-[var(--space-sm)] sm:grid-cols-2">
                {menu.dishes.map((dish) => {
                  const currentQty = qtyByDish.get(dish.dish_id) ?? 0;
                  return (
                    <DishCard
                      key={dish.dish_id}
                      dish={dish}
                      allowed={dish.allowed}
                      why={dish.why}
                      adding={updatingDishId === dish.dish_id}
                      onAdd={(dishId) => void handleQuantity(dishId, currentQty + 1)}
                    />
                  );
                })}
              </div>
            ) : (
              <p className="mt-[var(--space-sm)] text-sm text-[var(--color-ink-2)]">Loading menu…</p>
            )}
          </section>
        </div>
      </div>
    );
  }

  return (
    <div className="container-ledger py-[var(--space-xl)]">
      <div className="mx-auto max-w-2xl flex flex-col gap-[var(--space-lg)]">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[var(--color-ink)]">Join a group order</h1>
          <p className="mt-[var(--space-2xs)] text-base text-[var(--color-ink-2)]">
            Add your own dishes from your friend&apos;s chosen restaurant. Every dish is checked against your own diet and allergens.
          </p>
        </div>

        {endedNotice && (
          <div role="status" className="ledger-well p-[var(--space-md)] text-sm font-semibold text-[var(--color-ink)]">
            {endedNotice}
          </div>
        )}

        {refusal && <RefusalBanner refusal={refusal} />}

        {otherGroup && (
          <div role="status" className="ledger-well p-[var(--space-md)] text-sm text-[var(--color-ink)]">
            <p>This is the link of another group. You are still in a group order, and your dishes stay there.</p>
            <button
              type="button"
              onClick={() => {
                window.history.replaceState(null, '', `/group#${otherGroup.link}`);
                setFriendKey(otherGroup.key);
                setOtherGroup(null);
                setJoinInfo(null);
              }}
              className="btn-quiet mt-[var(--space-sm)] min-h-10 px-[var(--space-md)] text-sm"
            >
              Back to the group you are in
            </button>
          </div>
        )}

        {joinInfo ? (
          <form onSubmit={handleJoin} className="ledger-card p-[var(--space-lg)] flex flex-col gap-[var(--space-md)]">
            <div className="border-b border-[var(--color-rule)] pb-[var(--space-sm)]">
              <h2 className="text-xl font-bold text-[var(--color-ink)]">{joinInfo.restaurant.name}</h2>
              <p className="mt-[var(--space-3xs)] text-sm text-[var(--color-ink-2)]">
                {joinInfo.restaurant.city}, {joinInfo.restaurant.cuisine}, open {joinInfo.restaurant.open_hours}
              </p>
            </div>

            <div>
              <label htmlFor="friend-name" className="block text-sm font-semibold text-[var(--color-ink)]">
                Your name
              </label>
              <input
                id="friend-name"
                type="text"
                required
                maxLength={40}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Priya"
                className="field-input mt-[var(--space-2xs)]"
              />
            </div>

            <fieldset className="border-0 p-0 m-0">
              <legend className="text-sm font-semibold text-[var(--color-ink)]">Your diet</legend>
              <div className="mt-[var(--space-xs)] grid grid-cols-2 gap-[var(--space-xs)] sm:grid-cols-4">
                {DIETS.map((d) => (
                  <label
                    key={d}
                    className="flex items-center gap-[var(--space-xs)] rounded-[var(--radius-sm)] border border-[var(--color-rule)] px-[var(--space-sm)] py-[var(--space-xs)] text-sm cursor-pointer"
                  >
                    <input
                      type="radio"
                      name="friend-diet"
                      value={d}
                      checked={diet === d}
                      onChange={() => setDiet(d)}
                    />
                    <span>{d}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            <fieldset className="border-0 p-0 m-0">
              <legend className="text-sm font-semibold text-[var(--color-ink)]">Labelled allergens to avoid</legend>
              <div className="mt-[var(--space-xs)] grid grid-cols-2 gap-[var(--space-xs)] sm:grid-cols-4">
                {ALLERGENS.map((allergen) => {
                  const checked = selectedAllergens.includes(allergen);
                  return (
                    <label
                      key={allergen}
                      className="flex items-center gap-[var(--space-xs)] rounded-[var(--radius-sm)] border border-[var(--color-rule)] px-[var(--space-sm)] py-[var(--space-xs)] text-sm cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setSelectedAllergens((prev) =>
                            checked ? prev.filter((a) => a !== allergen) : [...prev, allergen],
                          )
                        }
                      />
                      <span>{allergen.replace('_', ' ')}</span>
                    </label>
                  );
                })}
              </div>
            </fieldset>

            <div>
              <label htmlFor="friend-extra-allergies" className="block text-sm font-semibold text-[var(--color-ink)]">
                Other allergies (comma-separated, optional)
              </label>
              <input
                id="friend-extra-allergies"
                type="text"
                value={extraAllergies}
                onChange={(e) => setExtraAllergies(e.target.value)}
                placeholder="e.g. sesame"
                className="field-input mt-[var(--space-2xs)]"
              />
            </div>

            <p className="rounded-[var(--radius-sm)] bg-[var(--color-paper-2)] px-[var(--space-sm)] py-[var(--space-xs)] text-sm text-[var(--color-ink)]">
              The host sees your name, diet, and allergens.
            </p>

            <button type="submit" disabled={joining} aria-busy={joining} className="btn-primary">
              {joining ? 'Joining…' : 'Join group order'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleOpenPastedLink} className="ledger-card p-[var(--space-lg)] flex flex-col gap-[var(--space-sm)]">
            <label htmlFor="group-link-input" className="block text-sm font-semibold text-[var(--color-ink)]">
              Paste a group link or token
            </label>
            <div className="flex flex-col gap-[var(--space-xs)] sm:flex-row">
              <input
                id="group-link-input"
                type="text"
                value={manualInput}
                onChange={(e) => setManualInput(e.target.value)}
                placeholder="https://.../group#..."
                className="field-input flex-1 mono-id"
              />
              <button type="submit" className="btn-primary">
                Open link
              </button>
            </div>
            <p className="text-sm text-[var(--color-ink-2)]">
              Want to start a group order yourself? Add a dish on the{' '}
              <Link href="/chat" className="font-semibold text-[var(--color-accent)] underline underline-offset-4">
                order desk
              </Link>{' '}
              and choose Start group order.
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
