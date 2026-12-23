import { useCallback } from 'react';
import { useTheDesk } from '@/components/frame/DeskProvider';
import { fetchMenu } from '@/components/lib/api';
import { useMenu } from '@/components/lib/use-menu';

/** A menu for the person of this page. What was named in the talk is marked before a tap, not refused after it. */
export function useOwnMenu(restaurantId: string | null) {
  const { chat, asked } = useTheDesk();
  const chatId = asked && chat.messages.length > 0 ? chat.chatId : undefined;
  const load = useCallback((id: string) => fetchMenu(id, chatId), [chatId]);
  // The server stores a new rule at the end of the answer, so the menu is read again then.
  return useMenu(restaurantId, load, JSON.stringify([asked, chat.isBusy]));
}
