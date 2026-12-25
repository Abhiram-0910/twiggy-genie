import type { AnswerLanguage } from '@/contract/policy';
import type { Language } from './language';
import { plain } from './plain';

/** What the user chose, as the language of the answers. `auto` is missing: then each message says it. */
export const CHOSEN: Partial<Record<AnswerLanguage, Language>> = { en: 'English', hi: 'Hindi', te: 'Telugu', hinglish: 'Hinglish' };

const NAMES: [Exclude<AnswerLanguage, 'auto'>, string][] = [
  ['hinglish', 'hinglish|हिंग्लिश|హింగ్లిష్'], ['en', 'english|angre[zj]i|अंग्रेज़ी|अंग्रेज़ी|अंग्रेजी|इंग्लिश|ఇంగ్లీష్|ఇంగ్లిష్|ఆంగ్లం'],
  ['hi', 'hindi|हिंदी|हिन्दी|హిందీ'], ['te', 'telugu|तेलुगु|तेलुगू|తెలుగు'],
];
const START = '(?<![\\p{L}\\p{M}\\p{N}])';
const END = '(?![\\p{L}\\p{M}\\p{N}])';
const ANSWER = '(?:reply|replies|answers?|respond|speak|talk|write|explain|tell me|switch|change)';
/** The wishes for one language. X stands for its name. */
const SAYS = (name: string) => new RegExp([
  `${START}${ANSWER}(?: back| only| it| everything| to me| with me| to us| me)* (?:in|to) (?:only )?(?:${name})(?: only)?${END}`,
  `^(?:in )?(?:${name})(?: only)?(?: please| pls)?[.! ]*$`,
  `${START}(?:${name}) (?:me|mein|mai|main|में) (?:hi )?(?:jawa?b|baat|bol[a-z]*|bata[a-z]*|likh[a-z]*|reply|answer|samjha[a-z]*|जवाब|बात|बोल[\\p{L}\\p{M}]*|बता[\\p{L}\\p{M}]*|लिख[\\p{L}\\p{M}]*)(?: (?:do|dena|dijiye|karo|karna|kijiye|दो|देना|दीजिए|करो|करना|कीजिए))?${END}`,
  `${START}(?:${name}) ?(?:lo|లో) (?:maa?tla[a-z]*|chepp[a-z]*|java+bu|samadhanam|reply|answer|మాట్లాడ[\\p{L}\\p{M}]*|చెప్ప[\\p{L}\\p{M}]*|జవాబు|సమాధానం)(?: (?:ivvu|ivvandi|cheppu|cheppandi|ఇవ్వు|ఇవ్వండి|చెప్పు|చెప్పండి))?${END}`,
].join('|'), 'u');
const FINDERS = NAMES.map(([choice, name]) => [choice, SAYS(name)] as const);
const AS_I_SPEAK = new RegExp(`${START}${ANSWER}(?: back| only| to me| with me| me)* in (?:the (?:same )?language (?:that |which )?i (?:speak|use|write|type)|my (?:own )?language)${END}`, 'u');
const REFUSES = new RegExp(`(?:n't|${START}(?:dont|not|never|no)|cannot)(?: \\p{L}+)? $`, 'u');
/** What may stand beside it when the message wishes for nothing else. */
const BESIDE = /(?<![\p{L}\p{M}])(?:please|pls|now|ok|okay|genie|hey|hi|from|on|onwards?|always|only|can|could|will|would|you|i|want|to|thanks|thank|and|ji|ab|se|abhi|aap|mujhe|mujhse|naku|naatho|andi|ippudu|अब|से|मुझे|मुझसे|आप|कृपया|जी|నాకు|నాతో|ఇప్పుడు|ఇక|నుండి|దయచేసి|అండి)(?![\p{L}\p{M}])/gu;

/** "Reply in Telugu", "hindi mein baat karo", "తెలుగులో చెప్పు". `rest`: the message without it. `only`: nothing else is wished for. */
export function languageWish(message: string): { choice: AnswerLanguage; rest: string; only: boolean } | null {
  const text = plain(message);
  for (const [choice, finder] of [...FINDERS, ['auto', AS_I_SPEAK] as const]) {
    const found = finder.exec(text);
    if (!found || REFUSES.test(text.slice(0, found.index))) continue;
    const rest = `${text.slice(0, found.index)} ${text.slice(found.index + found[0].length)}`;
    return { choice, rest: rest.trim(), only: !/[\p{L}\p{N}]/u.test(rest.replace(BESIDE, ' ')) };
  }
  return null;
}
