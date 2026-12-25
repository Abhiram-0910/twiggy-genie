import type { AskedFor } from '@/contract';
import { favouriteRestaurants, suggest } from '@/server/suggestions';
import { plain } from './plain';

const USUAL = /\b(?:my usual|the usual|usual (?:order|one|dish|food)|same as (?:last time|before|always|usual)|last time|(?:my )?last order|order again|reorder|hamesha|wahi wala|phir se wahi|pichh?l[aei]|eppudu|mamulu(?:ga)?|malli ade)\b|हमेशा|वही|पिछल|ఎప్పట|ఎప్పుడూ|మామూలు|మళ్లీ అదే/iu;
const FAVOURITE = /\b(?:fav(?:ou?rite)? (?:restaurant|place|kitchen|cafe|spot|joint)|(?:restaurant|place|kitchen) (?:that )?i (?:like|love|order from|go to) (?:the )?(?:most|best)|(?:meri |mera |apna )?(?:pasand[ie]da|manpasand|favou?rite) (?:restaurant|jagah|dhaba|hotel)|(?:naa? )?ishtamaina (?:restaurant|hotel))|(?:पसंदीदा|मनपसंद|फ़ेवरेट|फेवरेट) (?:रेस्टोरेंट|रेस्तराँ|होटल|जगह)|ఇష్టమైన (?:రెస్టారెంట్|హోటల్)|ఫేవరెట్/u;
const NOW = /\b(?:good (?:right )?now|(?:at|for) this (?:time|hour)|this time of (?:the )?day|(?:suggest|recommend) (?:me )?(?:something|anything|a dish|some food)|what (?:do|would|can) you (?:suggest|recommend)|what should i (?:eat|have|order)|abhi kya|is time kya|kya kha(?:oo|u|oon|un|na chahiye)|ippudu em|em tin(?:ali|amantav))|अभी क्या|क्या खा|ఇప్పుడు ఏ|ఏం తిన/iu;

/**
 * The same facts as GET /api/suggestions, but only when the message asks for them, because every fact costs tokens.
 * `choose`: the user answered a question with "anything".
 */
export async function hintsFor(userId: string, message: string, bans: AskedFor | null, choose: boolean): Promise<object | null> {
  const [usual, now] = [USUAL, NOW].map((words) => words.test(plain(message)));
  const favourite = FAVOURITE.test(plain(message)) && { favourite_restaurant: (await favouriteRestaurants(userId))[0] ?? 'none, because there is no order yet' };
  if (!usual && !now && !choose) return favourite || null;
  const facts = await suggest(userId, bans);
  if (!facts.ok) return favourite || null;
  const suits = facts.now.dishes.map(({ dish, restaurant }) => ({ dish_id: dish.dish_id, name: dish.name, restaurant: restaurant.name, price: dish.price, eta_minutes: dish.eta_minutes }));
  return {
    ...favourite,
    ...(usual && {
      usual: facts.usual.map(({ dish, restaurant, times, quantity }) => ({
        dish_id: dish.dish_id, name: dish.name, restaurant: restaurant.name, price: dish.price, ordered_times: times, last_quantity: quantity,
      })),
      usual_not_possible_today: facts.not_today.map(({ name, restaurant, why }) => ({ name, restaurant, why })),
    }),
    ...(now && {
      now_in_india: {
        hour: facts.now.hour, meal: facts.now.meal, suits,
      },
    }),
    ...(choose && { user_leaves_the_choice_to_you: { suits } }),
  };
}
