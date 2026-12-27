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
const THING = '(?:page|pages|app|website|site|screen|menu|buttons|voice|microphone|mic|language|answers?|replies|everything|bhasha|bhaasha|zubaan|bhasa|पेज|ऐप|साइट|भाषा|आवाज़|आवाज|పేజీ(?:ని)?|యాప్|సైట్|భాష(?:ను)?|గొంతు)';
const DO = '(?:kar|karo|kardo|badal[a-z]*|dikha[a-z]*|rakh[a-z]*|chey[a-z]*|maa?rch[a-z]*|choopinch[a-z]*|chupinch[a-z]*|pett[a-z]*|कर|करो|बदल[\\p{L}\\p{M}]*|दिखा[\\p{L}\\p{M}]*|रख[\\p{L}\\p{M}]*|చేయ[\\p{L}\\p{M}]*|చెయ్య[\\p{L}\\p{M}]*|మార్చ[\\p{L}\\p{M}]*|చూపించ[\\p{L}\\p{M}]*|పెట్ట[\\p{L}\\p{M}]*)(?: (?:do|dena|dijiye|दो|देना|दीजिए))?';
const SAYS = (name: string) => new RegExp([
  `${START}(?:show|display|set|change|switch|turn|put|make|get|have|want|keep)(?: me| us)?(?: (?:the|this|my|your|whole|entire|of|language))* ${THING}(?: (?:and|of|the|this|my|your|language|${THING}))*(?: back)?(?: (?:in|to|into))? (?:${name})${END}`,
  `${START}${THING} (?:in|to) (?:${name})${END}`,
  `${START}${THING}(?: (?:ko|ki|ka|को|की|का|language|bhasha|भाषा|భాష))* (?:${name})(?:లో|కి|కు|గా)?(?: (?:me|mein|mai|main|lo|में))? ?${DO}${END}`,
  `${START}${ANSWER}(?: back| only| it| everything| to me| with me| to us| me)* (?:in|to) (?:only )?(?:${name})(?: only)?${END}`,
  `^(?:in )?(?:${name})(?: only)?(?: please| pls)?[.! ]*$`,
  `${START}(?:${name}) (?:me|mein|mai|main|में) (?:hi )?(?:jawa?b|baat|bol[a-z]*|bata[a-z]*|likh[a-z]*|reply|answer|samjha[a-z]*|जवाब|बात|बोल[\\p{L}\\p{M}]*|बता[\\p{L}\\p{M}]*|लिख[\\p{L}\\p{M}]*)(?: (?:do|dena|dijiye|karo|karna|kijiye|दो|देना|दीजिए|करो|करना|कीजिए))?${END}`,
  `${START}(?:${name}) ?(?:lo|లో) (?:maa?tla[a-z]*|chepp[a-z]*|java+bu|samadhanam|reply|answer|మాట్లాడ[\\p{L}\\p{M}]*|చెప్ప[\\p{L}\\p{M}]*|జవాబు|సమాధానం)(?: (?:ivvu|ivvandi|cheppu|cheppandi|ఇవ్వు|ఇవ్వండి|చెప్పు|చెప్పండి))?${END}`,
].join('|'), 'u');
const FINDERS = NAMES.map(([choice, name]) => [choice, SAYS(name)] as const);
const AS_I_SPEAK = new RegExp(`${START}${ANSWER}(?: back| only| to me| with me| me)* in (?:the (?:same )?language (?:that |which )?i (?:speak|use|write|type)|my (?:own )?language)${END}`, 'u');
const REFUSES = new RegExp(`(?:n't|${START}(?:dont|not|never|no)|cannot)(?: \\p{L}+)? $`, 'u');
/** What may stand beside it when the message wishes for nothing else. */
const BESIDE = /(?<![\p{L}\p{M}])(?:please|pls|now|ok|okay|genie|and|aur|both|too|also|hey|hi|from|on|onwards?|always|only|can|could|will|would|you|i|want|to|thanks|thank|and|ji|ab|se|abhi|aap|mujhe|mujhse|naku|naatho|andi|ippudu|अब|से|मुझे|मुझसे|आप|कृपया|जी|నాకు|నాతో|ఇప్పుడు|ఇక|నుండి|దయచేసి|అండి)(?![\p{L}\p{M}])/gu;

/** The language that he chose. Spoken, it must also stand in what was heard: a model that cleans a sentence cannot choose for him. */
export function languageChosen(texts: string[]): AnswerLanguage | null {
  const [choice = null, ...others] = texts.map((text) => languageWish(text)?.choice ?? null);
  return others.every((other) => other === choice) ? choice : null;
}

/** "Reply in Telugu", "hindi mein baat karo", "తెలుగులో చెప్పు". `rest`: the message without it. `only`: nothing else is wished for. */
export function languageWish(message: string): { choice: AnswerLanguage; rest: string; only: boolean } | null {
  const text = plain(message);
  for (const [choice, finder] of [...FINDERS, ['auto', AS_I_SPEAK] as const]) {
    const found = finder.exec(text);
    if (!found || REFUSES.test(text.slice(0, found.index))) continue;
    const rest = `${text.slice(0, found.index)} ${text.slice(found.index + found[0].length)}`;
    // "Speak Telugu and show the page in Telugu" is one wish, said twice.
    const more = languageWish(rest);
    if (more?.choice === choice) return more;
    return { choice, rest: rest.trim(), only: !/[\p{L}\p{N}]/u.test(rest.replace(BESIDE, ' ')) };
  }
  return null;
}
