import { readBans, tagged } from '@/agent/bans';
import { COMMON, wordsOf } from '@/agent/ordinary';
import { plain } from '@/agent/plain';
import { inDigits } from '@/agent/quantity';

/** The dishes that are asked for most, each in three scripts. Beside a dish that is missing here nothing can be compared. */
const DISHES = [
  'bir[iy]+anis?|briyanis?|बिरयानी|बिरियानी|బిర్యానీ|బిర్యాని|బిరియానీ', 'dosas?|dosai|डोसा|दोसा|దోస|దోశ|దోసె', 'idl[iy]s?|इडली|ఇడ్లీ|ఇడ్లి', 'vad[ae]s?|वड़ा|वडा|వడ|వడలు',
  'paneer|panir|पनीर|పనీర్', 'naans?|नान|నాన్', 'rotis?|रोटी|రోటీ|రోటి', 'parathas?|पराठा|పరాటా|పరాఠా', 'pizzas?|पिज़्ज़ा|पिज्जा|पिज़्जा|పిజ్జా', 'burgers?|बर्गर|బర్గర్',
  'noodles?|नूडल्स|నూడిల్స్|నూడుల్స్', 'samosas?|समोसा|समोसे|సమోసా', 'lass[iy]s?|लस्सी|లస్సీ', 'momos?|मोमो|मोमोज|మోమో|మోమోస్', 'chicken|murgh?|चिकन|मुर्गा?|చికెన్|కోడి', 'mutton|मटन|మటన్',
  'chole|choley|छोले|ఛోలే', 'bhatur[ae]s?|भटूरे|भटूरा|భటూరే', 'pav|पाव|पाओ|పావ్', 'bhaji|भाजी|భాజీ', 'pani|पानी|పానీ', 'puri|poori|पूरी|పూరీ', 'thalis?|थाली|థాలీ', 'khichdi|खिचड़ी|కిచిడీ', 'upma|उपमा|ఉప్మా',
  'sambh?ar|सांभर|సాంబార్', 'tikka|टिक्का|టిక్కా', 'masala|मसाला|మసాలా', 'curry|करी|కర్రీ|కూర', 'rice|राइस|चावल|రైస్|అన్నం', 'rolls?|रोल|రోల్', 'salad|सलाद|సలాడ్', 'gulab|गुलाब|గులాబ్', 'jamuns?|जामुन|జామూన్',
  'rasmalai|रसमलाई|రసమలై', 'manchurian|मंचूरियन|మంచూరియన్', 'daa?l|दाल|డాల్|దాల్|పప్పు', 'makhani|मखनी|मक्खनी|మఖనీ', 'kada?h?ai|karahi|कढ़ाई|कड़ाई|कड़ाही|कढ़ाही|కడాయి|కఢాయి',
].map((words) => new RegExp(`^(?:${words})$`.normalize('NFC'), 'u'));
/** Words of a refusal, which is compared as a rule, and "se" as in "300 se kam". */
const BESIDE = new Set('se से no not without avoid allergic allergy nahi nahin mat bina vaddu नहीं नही मत बिना एलर्जी వద్దు వద్దండి లేకుండా అలర్జీ'.split(' ').map((word) => word.normalize('NFC')));

/** The number that stands in front of a dish belongs to it. A larger one is a price or a time. */
const PORTIONS = 20;

type Order = { bans: string; wishes: string; /** A word that is neither a dish of the list nor a common one. */ strange: boolean };
function orderIn(line: string): Order {
  const text = inDigits(line);
  const wishes: string[] = [];
  let strange = false;
  let count = '';
  for (const word of wordsOf(tagged(text).replace(/@(\w+)/g, (_, food: string) => ` '${food.replace('_', '')} `).replace(/(\d+)(?= ?(?:min|मिनट|నిమిష))/gu, '$1m'))) {
    const dish = word.startsWith("'") ? word : String(DISHES.findIndex((names) => names.test(word)));
    if (/^\d+m?$/.test(word)) {
      if (count) wishes.push(count);
      count = word === '1' ? '' : word;
      if (!(Number(count) <= PORTIONS)) { wishes.push(count); count = ''; }
    } else if (dish !== '-1') {
      wishes.push(`${count || 1} x ${dish}`);
      count = '';
    } else if (!COMMON.has(word) && !BESIDE.has(word)) strange = true;
  }
  if (count) wishes.push(count);
  const { exclude_allergens = [], diet } = readBans(line);
  return { bans: [...exclude_allergens, diet].sort().join(), wishes: wishes.sort().join(), strange };
}

/**
 * The line that the page shows for a spoken message: the cleaned sentence in the language and script that was spoken. It is only for the
 * eyes, no rule, price or yes is read from it. Where it is missing, where it names other dishes, numbers or foods to avoid than the sentence
 * that the server got, and where code cannot tell, the page shows what was heard (D292).
 */
export function shownLine({ shown = '', understood, heard }: { shown?: string; understood: string; heard: string }): string {
  const line = shown.trim();
  const [one, other] = [orderIn(line), orderIn(understood)];
  const same = line && (plain(line) === plain(understood) || (!one.strange && !other.strange && one.bans === other.bans && one.wishes === other.wishes));
  return same ? line : heard.trim() || understood.trim();
}
