import type { Allergen, Diet, Meal, OrderStatus } from '@/contract';

export const DIET_WORDS: Record<Diet, string> = { veg: 'Veg', jain: 'Jain', eggetarian: 'Veg and egg', nonveg: 'Any diet' };
export const MEAL_WORDS: Record<Meal, string> = { breakfast: 'breakfast', lunch: 'lunch', snack: 'a snack', dinner: 'dinner', late_night: 'a late bite' };
export const plain = (food: string) => food.replaceAll('_', ' ');
export const upperFirst = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
export const foodName = (food: Allergen | string) => upperFirst(plain(food));

export const rupees = (amount: number) => `₹${amount.toLocaleString('en-IN')}`;
export const many = (count: number, one: string, more = `${one}s`) => `${count.toLocaleString('en-IN')} ${count === 1 ? one : more}`;

export const clockTime = (iso: string) => new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
export const dayAndTime = (iso: string) => `${new Date(iso).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}, ${clockTime(iso)}`;

/** The road of an order, in the order of the server. */
export const ROAD: { status: OrderStatus; word: string; says: string }[] = [
  { status: 'PLACED', word: 'Placed', says: 'The kitchen has your order.' },
  { status: 'ACCEPTED', word: 'Accepted', says: 'The kitchen said yes.' },
  { status: 'PREPARING', word: 'Cooking', says: 'Your food is being made.' },
  { status: 'OUT_FOR_DELIVERY', word: 'On the way', says: 'Your food is on the road.' },
  { status: 'DELIVERED', word: 'Delivered', says: 'Enjoy your meal.' },
];
const CANCELLED = { word: 'Cancelled', says: 'Nothing will be cooked.' };
export const statusWords = (status: OrderStatus) => ROAD.find((step) => step.status === status) ?? CANCELLED;
export const isRunning = ({ status }: { status: OrderStatus }) => status !== 'DELIVERED' && status !== 'CANCELLED';
/** The server marks a friend's line in its name. People see the friend's own name elsewhere. */
export const withoutLabel = (name: string) => name.replace(/ \(Friend \d+\)$/, '');
export function itemsLine(items: { name: string; quantity: number }[]) {
  const counts = new Map<string, number>();
  for (const { name, quantity } of items) counts.set(withoutLabel(name), (counts.get(withoutLabel(name)) ?? 0) + quantity);
  return [...counts].map(([name, quantity]) => `${quantity} ${name}`).join(', ');
}
