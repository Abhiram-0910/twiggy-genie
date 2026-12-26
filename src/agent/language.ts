export type Language = 'English' | 'Hinglish' | 'Hindi' | 'Telugu';

/** Words that are no English and no part of a dish name in the data. A test proves the second. */
const HINGLISH = new Set(`mujhe mujhko hume humko chahiye chaiye chahie kuch kya kaun kaunsa hai hain hoon nahi nahin nai karo kardo kar dedo dijiye
  mera mere meri aur ka ke ki ko bhai yaar achha accha acha teekha tikha theekha meetha khana khaana khaunga bina wala wale wali haan theek thik jaldi
  kam zyada jyada sasta sab mangwa mangwao mangao batao dikhao chalega andar wahi phir toh kitna kitne kitni hoga raha rahi abhi mat ek ho gaya kuchh`.split(/\s+/));
const TELUGU = new Set(`naku naaku maku kavali kaavali vaddu voddu vadhu cheyyi cheyi cheyandi cheyyandi emi emaina enti undi unda unnayi lekunda
  nenu memu konchem takkuva ekkuva lopu lopala ivvu ivvandi pettu pettandi avunu avnu oka rendu tinali tinadaniki bagundi manchi ippudu kosam
  kooda inka chupinchu cheppu istam ledu`.split(/\s+/));

/**
 * The language to answer in. A yes, a tapped button or a bare dish name says nothing about it, so the language from before stays.
 * Telugu in Latin letters counts as Telugu.
 */
export function languageOf(message: string, before: Language = 'English'): Language {
  if (/\p{Script=Telugu}/u.test(message)) return 'Telugu';
  if (/\p{Script=Devanagari}/u.test(message)) return 'Hindi';
  const words = message.toLowerCase().match(/[a-z]+/g) ?? [];
  const hindi = words.filter((word) => HINGLISH.has(word)).length;
  const telugu = words.filter((word) => TELUGU.has(word)).length;
  if (telugu > hindi) return 'Telugu';
  if (hindi) return 'Hinglish';
  return words.length < 3 ? before : 'English';
}

/**
 * The same for a spoken message. The voice sometimes hands an English sentence over for what was said in Telugu. Two signs must agree
 * before that counts: the language that it names and the words that were heard, because each alone is wrong now and then.
 */
export function languageSpoken(message: string, { heard, language }: { heard?: string; language?: Language }, before?: Language): Language {
  const written = languageOf(message, language ?? before);
  return written === 'English' && heard && language && languageOf(heard) === language ? language : written;
}
