'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { FriendGroup, JoinInput, Refusal, RestaurantCard } from '@/contract';
import { fetchFriendGroup, fetchFriendMenu, fetchGroupJoinInfo, joinGroupByLink, leaveFriendGroup, setFriendItem } from './api';
import { useMenu } from './use-menu';

const KEY = 'twiggy_group_friend_key';
const LOOK_EVERY_MS = 5000;
const OVER = 'This group order has ended or been placed.';

/** `link` is the token the friend joined with, so that a link of another group is noticed. */
type Joined = { key: string; link: string };
type Invite = { token: string; restaurant: RestaurantCard; expires_at: string };

function readJoined(): Joined | null {
  try {
    return JSON.parse(window.sessionStorage.getItem(KEY) ?? 'null') as Joined | null;
  } catch {
    return null;
  }
}
function storeJoined(joined: Joined | null) {
  try {
    if (joined) window.sessionStorage.setItem(KEY, JSON.stringify(joined));
    else window.sessionStorage.removeItem(KEY);
  } catch {
    // Without storage the friend stays in the group until this page is closed.
  }
}

/** The side of a friend: the link in the address, the way in, the own dishes. A friend needs no account. */
export function useFriend() {
  const [ready, setReady] = useState(false);
  const [invite, setInvite] = useState<Invite | null>(null);
  const [key, setKey] = useState<string | null>(null);
  /** A group this tab is still in, while the link of another one is open. */
  const [other, setOther] = useState<Joined | null>(null);
  const [group, setGroup] = useState<FriendGroup | null>(null);
  const [ended, setEnded] = useState<string | null>(null);
  const [refusal, setRefusal] = useState<Refusal | null>(null);
  const [busyId, setBusyId] = useState<string | undefined>();
  const loadMenu = useCallback(() => fetchFriendMenu(key ?? ''), [key]);
  const { menu, problem: menuProblem, reload } = useMenu(key, loadMenu);

  const forget = useCallback((why: string) => {
    storeJoined(null);
    setKey(null);
    setGroup(null);
    setEnded(why);
  }, []);

  useEffect(() => {
    let current = true;
    async function openAddress() {
      const token = window.location.hash.slice(1).trim();
      const joined = readJoined();
      if (joined && (!token || token === joined.link)) {
        if (current) setKey(joined.key);
      } else if (token) {
        const res = await fetchGroupJoinInfo(token);
        if (!current) return;
        if (res.ok) {
          setInvite({ token, restaurant: res.restaurant, expires_at: res.expires_at });
          setOther(joined);
        } else if (joined) setKey(joined.key);
        else if (res.refusal.code === 'NOT_FOUND') setEnded('This link has ended. Ask your friend for a new one.');
        else setRefusal(res.refusal);
      }
      if (current) setReady(true);
    }
    const timer = setTimeout(() => void openAddress(), 0);
    const onHash = () => {
      setKey(null);
      setGroup(null);
      setInvite(null);
      setEnded(null);
      setRefusal(null);
      void openAddress();
    };
    window.addEventListener('hashchange', onHash);
    return () => {
      current = false;
      clearTimeout(timer);
      window.removeEventListener('hashchange', onHash);
    };
  }, []);

  const noMenuRef = useRef(false);
  useEffect(() => {
    noMenuRef.current = menuProblem !== null;
  }, [menuProblem]);
  useEffect(() => {
    if (!key) return;
    let stopped = false;
    const look = () => {
      if (stopped || document.visibilityState !== 'visible') return;
      if (noMenuRef.current) reload();
      void fetchFriendGroup(key).then((res) => {
        if (stopped) return;
        if (res.ok) setGroup(res.group);
        // Only "over" ends it. The key comes once, so a lost connection must not throw it away: the next round asks again.
        else if (res.refusal.code === 'NOT_FOUND') forget(OVER);
      });
    };
    look();
    const timer = setInterval(look, LOOK_EVERY_MS);
    document.addEventListener('visibilitychange', look);
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', look);
    };
  }, [key, reload, forget]);

  async function join(input: JoinInput) {
    if (!invite) return;
    setRefusal(null);
    const res = await joinGroupByLink(invite.token, input);
    if (!res.ok) return setRefusal(res.refusal);
    storeJoined({ key: res.friend_key, link: invite.token });
    setKey(res.friend_key);
    setGroup(res.group);
    setInvite(null);
    setOther(null);
  }
  async function setQuantity(dish_id: string, quantity: number) {
    if (!key) return;
    setBusyId(dish_id);
    setRefusal(null);
    const res = await setFriendItem(key, { dish_id, quantity });
    setBusyId(undefined);
    if (res.ok) setGroup(res.group);
    else if (res.refusal.code === 'NOT_FOUND' && /group/i.test(res.refusal.message)) forget(OVER);
    else setRefusal(res.refusal);
  }
  async function leave() {
    if (!key) return;
    const res = await leaveFriendGroup(key);
    if (!res.ok && res.refusal.code !== 'NOT_FOUND') return setRefusal(res.refusal);
    forget(res.ok ? 'You left. Your dishes are out of the order.' : OVER);
  }
  const goBack = () => {
    if (!other) return;
    window.history.replaceState(null, '', `/group#${other.link}`);
    setInvite(null);
    setKey(other.key);
    setOther(null);
  };

  return { ready, isFriend: Boolean(invite || key || ended || refusal), invite, other, group, menu, menuProblem, reloadMenu: reload, ended, refusal, busyId, join, setQuantity, leave, goBack };
}
export type Friend = ReturnType<typeof useFriend>;
