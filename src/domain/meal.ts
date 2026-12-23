import type { Meal } from '@/contract';
import { MEAL_DISHES } from '../../data/twiggy_genie_v1/labels';
export { MEAL_DISHES };

const clock = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', hourCycle: 'h23' });
/** The hour in India, wherever the server or the user is. */
export const hourInIndia = (now: Date) => Number(clock.format(now));

/** The day starts at 5: from 23 to 4 it is late night. */
export function mealAt(hour: number): Meal {
  const fromFive = hour < 5 ? hour + 24 : hour;
  return (Object.keys(MEAL_DISHES) as Meal[]).find((meal) => fromFive < MEAL_DISHES[meal].until)!;
}
