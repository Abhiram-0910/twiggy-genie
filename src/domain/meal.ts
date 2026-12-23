import type { Meal } from '@/contract';

/** Our own choice of what suits an hour. The words are parts of dish names that exist in the dataset; a test proves it. */
export const MEAL_DISHES: Record<Meal, { until: number; dishes: string[] }> = {
  breakfast: { until: 11, dishes: ['idli', 'dosa', 'upma', 'medu vada', 'paratha'] },
  lunch: { until: 16, dishes: ['thali', 'biryani', 'rice', 'khichdi', 'chole', 'grilled chicken bowl'] },
  snack: { until: 19, dishes: ['chaat', 'puri', 'pav', 'dabeli', 'medu vada', 'roll'] },
  dinner: { until: 23, dishes: ['biryani', 'butter', 'makhani', 'kadai', 'rogan josh', 'curry', 'masala dosa', 'thali', 'noodles'] },
  late_night: { until: 29, dishes: ['noodles', 'fried rice', 'biryani', 'roll', 'brownie', 'gulab jamun'] },
};

const clock = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', hourCycle: 'h23' });
/** The hour in India, wherever the server or the user is. */
export const hourInIndia = (now: Date) => Number(clock.format(now));

/** The day starts at 5: from 23 to 4 it is late night. */
export function mealAt(hour: number): Meal {
  const fromFive = hour < 5 ? hour + 24 : hour;
  return (Object.keys(MEAL_DISHES) as Meal[]).find((meal) => fromFive < MEAL_DISHES[meal].until)!;
}
