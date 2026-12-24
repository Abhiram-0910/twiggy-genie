import { useCallback } from 'react';
import { useTheDesk } from '@/components/frame/DeskProvider';
import { fetchMenu } from '@/components/lib/api';
import { hasAccount } from '@/components/lib/identity';
import { useMenu } from '@/components/lib/use-menu';

/** A menu for the person of this page. What was named in the talk is marked before a tap, not refused after it. */
export function useOwnMenu(restaurantId: string | null) {
  const { identity, chat, asked } = useTheDesk();
  const active = hasAccount(identity);
  const chatId = asked && chat.messages.length > 0 ? chat.chatId : undefined;
  const load = useCallback((id: string) => fetchMenu(id, chatId), [chatId]);
  // The server stores a new rule at the end of the answer, so the menu is read again then.
  return useMenu(active ? restaurantId : null, load, JSON.stringify([asked, chat.isBusy]));
}
