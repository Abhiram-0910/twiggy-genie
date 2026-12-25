import { foodsIn, tagged } from '@/agent/bans';
import { plain } from '@/agent/plain';
import { hundredsInDigits, numbersIn } from '@/agent/quantity';

/** The dishes that are asked for most, each in three scripts. A dish that is missing here is not compared. */
const DISHES = [
  'bir[iy]+anis?|briyanis?|बिरयानी|बिरियानी|బిర్యానీ|బిర్యాని|బిరియానీ', 'dosas?|dosai|डोसा|दोसा|దోస|దోశ|దోసె', 'idl[iy]s?|इडली|ఇడ్లీ|ఇడ్లి', 'vad[ae]s?|वड़ा|वडा|వడ|వడలు',
  'paneer|panir|पनीर|పనీర్', 'naans?|नान|నాన్', 'rotis?|रोटी|రోటీ|రోటి', 'parathas?|पराठा|పరాటా|పరాఠా', 'pizzas?|पिज़्ज़ा|पिज्जा|पिज़्जा|పిజ్జా', 'burgers?|बर्गर|బర్గర్',
  'noodles?|नूडल्स|నూడిల్స్|నూడుల్స్', 'samosas?|समोसा|समोसे|సమోసా', 'lass[iy]s?|लस्सी|లస్సీ', 'momos?|मोमो|मोमोज|మోమో|మోమోస్', 'chicken|murgh?|चिकन|मुर्गा?|చికెన్|కోడి', 'mutton|मटन|మటన్',
].map((words) => new RegExp(`(?<![\\p{L}\\p{M}])(?:${words})(?![\\p{L}\\p{M}])`, 'u'));

const foodsOf = (text: string) => [...new Set(foodsIn(tagged(plain(text))))].sort().join();
const dishesOf = (text: string) => DISHES.flatMap((dish, at) => (dish.test(plain(text)) ? [at] : [])).join();
/** One is left out: "a dosa", "ek dosa" and "dosa" are the same wish. */
const numbersOf = (text: string) => [...new Set(numbersIn(hundredsInDigits(plain(text))).filter((number) => number !== 1))].sort((a, b) => a - b).join();

/**
 * The line that the page shows for a spoken message: the cleaned sentence in the language and script that was spoken. It is only for the
 * eyes, no rule, price or yes is read from it. Where it is missing, or names another dish, food or number than the sentence that the server
 * got, the page shows what was heard.
 */
export function shownLine({ shown = '', understood, heard }: { shown?: string; understood: string; heard: string }): string {
  const line = shown.trim();
  const same = line && [foodsOf, dishesOf, numbersOf].every((of) => of(line) === of(understood));
  return same ? line : heard.trim() || understood.trim();
}
