'use client';

import { useCallback, useEffect, useState } from 'react';
import type { HostGroup, Refusal, Result } from '@/contract';
import { endHostGroup, fetchHostGroup, removeGroupFriend, startHostGroup } from './api';
import { useFirstLoad } from './use-first-load';

const LINK_KEY = 'twiggy_host_group_link';
const LOOK_EVERY_MS = 5000;

/** The end time says which link this is: a newer link of the same group has another one. */
type GroupLink = { token: string; expires_at: string };

function storedLink(): GroupLink | null {
  try {
    return JSON.parse(window.sessionStorage.getItem(LINK_KEY) ?? 'null') as GroupLink | null;
  } catch {
    return null;
  }
}

/** The open group order of the host. Friends change it at any time, so it is read again while the page is in view. */
export function useHostGroup(active: boolean, onNews: () => void) {
  const [group, setGroup] = useState<HostGroup | null>(null);
  const [loaded, setLoaded] = useState(false);
  /** The first look failed. Later ones are asked again by the timer. */
  const [problem, setProblem] = useState<Refusal | null>(null);
  const [link, setLink] = useState<GroupLink | null>(null);
  const [busy, setBusy] = useState<'link' | 'end' | number | null>(null);
  const [refusal, setRefusal] = useState<Refusal | null>(null);

  const load = useCallback(async () => {
    setProblem(null);
    const res = await fetchHostGroup();
    setProblem(res.ok ? null : res.refusal);
    if (!res.ok) return;
    setGroup(res.group);
    setLink((before) => before ?? storedLink());
    setLoaded(true);
  }, []);
  useFirstLoad(active, load);

  const isOpen = group !== null;
  useEffect(() => {
    if (!isOpen) return;
    const look = () => {
      if (document.visibilityState !== 'visible') return;
      void load();
      onNews();
    };
    const timer = setInterval(look, LOOK_EVERY_MS);
    document.addEventListener('visibilitychange', look);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', look);
    };
  }, [isOpen, load, onNews]);

  async function run<T extends { group: HostGroup | null }>(what: 'link' | 'end' | number, call: () => Promise<Result<T>>) {
    setBusy(what);
    setRefusal(null);
    const res = await call();
    setBusy(null);
    if (res.ok) setGroup(res.group);
    else setRefusal(res.refusal);
    return res;
  }

  /** Opens a group for the kitchen in the cart, or gives the open one a new link. */
  async function open() {
    const res = await run('link', startHostGroup);
    if (!res.ok) return;
    const next = { token: res.link_token, expires_at: res.group.expires_at };
    setLink(next);
    try {
      window.sessionStorage.setItem(LINK_KEY, JSON.stringify(next));
    } catch {
      // Without storage the link stands on the page until it is closed.
    }
  }
  const end = async () => (await run('end', endHostGroup)).ok;
  const remove = async (friend: number) => (await run(friend, () => removeGroupFriend(friend))).ok;

  return { group, loaded, problem: loaded ? null : problem, busy, refusal, token: group && link?.expires_at === group.expires_at ? link.token : null, load, open, end, remove };
}

export type GroupDesk = ReturnType<typeof useHostGroup>;
