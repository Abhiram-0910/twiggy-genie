import type { Allergen, Diet, Meal, Order, OrderStatus } from '@/contract';
import { type Sentence, WORDS } from '@/components/words';

export const DIET_WORDS: Record<Diet, Sentence> = { veg: 'Veg', jain: 'Jain', eggetarian: 'Veg and egg', nonveg: 'Any diet' };
export const MEAL_WORDS: Record<Meal, string> = { breakfast: 'breakfast', lunch: 'lunch', snack: 'a snack', dinner: 'dinner', late_night: 'a late bite' };
export const plain = (food: string) => food.replaceAll('_', ' ');
export const upperFirst = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
export const foodName = (food: Allergen | string, t = WORDS.en) => t.any(upperFirst(plain(food)));
/** "peanut, tree nut" */
export const foodList = (foods: string[], t = WORDS.en) => foods.map((food) => (t.language === 'en' ? plain(food) : foodName(food, t))).join(', ');

export const rupees = (amount: number) => `₹${amount.toLocaleString('en-IN')}`;
export const many = (count: number, one: string, more = `${one}s`) => `${count.toLocaleString('en-IN')} ${count === 1 ? one : more}`;

export const clockTime = (iso: string, t = WORDS.en) => new Date(iso).toLocaleTimeString(`${t.language}-IN`, { hour: 'numeric', minute: '2-digit' });
export const dayAndTime = (iso: string, t = WORDS.en) => `${new Date(iso).toLocaleDateString(`${t.language}-IN`, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}, ${clockTime(iso, t)}`;

/** The road of an order, in the order of the server. */
export const ROAD: { status: OrderStatus; word: Sentence; says: Sentence }[] = [
  { status: 'PLACED', word: 'Placed', says: 'The kitchen has your order.' },
  { status: 'ACCEPTED', word: 'Accepted', says: 'The kitchen said yes.' },
  { status: 'PREPARING', word: 'Cooking', says: 'Your food is being made.' },
  { status: 'OUT_FOR_DELIVERY', word: 'On the way', says: 'Your food is on the road.' },
  { status: 'DELIVERED', word: 'Delivered', says: 'Enjoy your meal.' },
];
const CANCELLED = { word: 'Cancelled', says: 'Nothing will be cooked.' } as const;
export function statusWords(status: OrderStatus, t = WORDS.en): { word: string; says: string } {
  const { word, says } = ROAD.find((step) => step.status === status) ?? CANCELLED;
  return { word: t(word), says: t(says) };
}
/** When the order reached a status, as the server says. The page never works a time out. */
export const reachedAt = ({ status_history }: Pick<Order, 'status_history'>, status: OrderStatus, t = WORDS.en) => {
  const reached = status_history?.find((one) => one.status === status)?.reached_at;
  return reached && clockTime(reached, t);
};
/** "Placed 7:30 pm, Accepted 7:31 pm": every status that was reached, also of a cancelled order. */
export const reachedLine = ({ status_history = [] }: Pick<Order, 'status_history'>, t = WORDS.en) => status_history.map(({ status, reached_at }) => `${statusWords(status, t).word} ${clockTime(reached_at, t)}`).join(', ');
export const isRunning = ({ status }: { status: OrderStatus }) => status !== 'DELIVERED' && status !== 'CANCELLED';
/** The server marks a friend's line in its name. People see the friend's own name elsewhere. */
export const withoutLabel = (name: string) => name.replace(/ \(Friend \d+\)$/, '');
export function itemsLine(items: { name: string; quantity: number }[]) {
  const counts = new Map<string, number>();
  for (const { name, quantity } of items) counts.set(withoutLabel(name), (counts.get(withoutLabel(name)) ?? 0) + quantity);
  return [...counts].map(([name, quantity]) => `${quantity} ${name}`).join(', ');
}
