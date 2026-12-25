import type { ChatStep } from '@/contract';
import { type Sentence, WORDS } from '@/components/words';

const PURPOSE: Record<ChatStep['tool'], Sentence> = {
  search_restaurants: 'Looking for dishes', get_menu: 'Reading a menu', add_to_cart: 'Putting a dish in the cart', update_cart_item: 'Changing the cart', view_cart: 'Looking at the cart',
  preview_order: 'Checking the cart for a bill', place_order: 'Placing the order you said yes to', track_order: 'Checking the order', cancel_order: 'Cancelling the order',
};
/** What Genie does. The server writes an English sentence with the values in it; the other languages name the tool's purpose. */
export const stepWords = ({ tool, says }: Pick<ChatStep, 'tool' | 'says'>, t = WORDS.en) => (t.language === 'en' ? says : t(PURPOSE[tool]));
