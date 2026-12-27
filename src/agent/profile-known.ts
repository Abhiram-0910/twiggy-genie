import { END, START, tagged } from './bans';
import { languageWish } from './language-wish';
import { wordsOf } from './ordinary';
import { plain } from './plain';
import { NUMBER_WORD, readAmounts } from './quantity';

/**
 * The words that can stand beside a value without changing what is meant. A word that is missing here costs one question (lead-82, A3), so nothing
 * that turns a sentence around may stand in it: no "not", "unless", "until", "today", "maybe", "wants". Verbs in their full forms only: "మార్చమన్నాడు" is "he told me to change it".
 */
const KNOWN = new Set([
  `forget change set update switch make put add include save remove delete drop clear erase take raise increase lower reduce bump edit correct move up down back
  please pls kindly can could will would you hey hi hello genie ok okay thanks thank and also then too just only the a an my our your own new saved current home delivery profile list
  to from in into on onto of off as at is be are am i i'm im i've we we've have has should changed now onwards permanently for good it that this too
  moved shifted relocated recently live food foods things ingredients preference eat avoid allergic intolerant rupees rupee rs inr bucks number all everything`,
  `mera meri mere apna apni apne naya nayi naye ko ka ki ke se me mein main mai pe hai hoon hun hu ho gaya gayi hua hogaya ab aage hamesha liye aur bhi ji kripya krupya rupaye rupay rupaiye rupya hum aap mujhe zara abhi
  badal badalo badlo badalna badaliye badaldo badha badhao badhaiye badhana ghata ghatao ghataiye ghatana hata hatao hataiye hatana hatado nikal nikaal nikalo nikaalo nikaliye mita mitao mitaiye jod jodo jodiye jodna joddo
  daal dal daalo dalo likh likho likhna likhiye rakh rakho rakhna rakhiye kar karo kardo karna kariye kijiye de do dena dijiye dijiyega lo shift`,
  `naa na nenu naku naaku ki ku ni nu ga gaa lo nundi nunchi ika ikapai ippati kotta kottha dayachesi andi mariyu kooda kuda rupayalu rupayalaku maaranu
  marchu maarchu marchandi maarchandi teeseyi theeseyi teeseyandi theeseyandi tolaginchu tolaginchandi cherchu cherchandi jodinchu jodinchandi pettu pettandi cheyi cheyyi cheyandi cheyyandi cheseyandi penchu penchandi tagginchu tagginchandi`,
  `मेरा मेरी मेरे अपना अपनी अपने नया नयी नई नए को का की के से में मैं पर है हूँ हूं हो गया गयी गई हुआ अब आगे हमेशा लिए और भी जी कृपया प्लीज़ प्लीज रुपये रुपए रूपये रुपया रु लिस्ट सूची हम आप मुझे अभी शिफ्ट शिफ़्ट
  बदल बदलो बदलना बदलिए बदलिये बदलें बढ़ा बढ़ाओ बढ़ाना बढ़ाइए बढ़ाएँ घटा घटाओ घटाना घटाइए घटाकर बढ़ाकर बदलकर हटाकर हटा हटाओ हटाना हटाइए हटाएँ निकाल निकालो निकालिए मिटा मिटाओ मिटाइए जोड़ जोड़ो जोड़ना जोड़िए जोड़ें
  डाल डालो डालिए लिख लिखो लिखिए रख रखो रखना रखिए रखें कर करो करना करें कीजिए कीजिये दो देना दीजिए दीजिये दें लो सेट सेव अपडेट`,
  `నా నేను నాకు మా మేము ని ను కి కు గా లో లోకి ఇక ఇకపై ఇప్పటి నుంచి నుండి కొత్త దయచేసి ప్లీజ్ అండి మరియు కూడా అలాగే ఇప్పుడు రూపాయలు రూపాయలకు రూపాయలకి రూపాయల రూపాయలుగా రూ జాబితా జాబితాలో జాబితాకు లిస్ట్ లిస్ట్‌లో మారాను మారిపోయాను మారాం
  మార్చండి మార్చు మార్చెయ్ మార్చేయండి తీసేయండి తీసేయి తీసెయ్ తీసెయ్యండి తీసివేయండి తొలగించండి తొలగించు చేర్చండి చేర్చు జోడించండి జోడించు పెట్టండి పెట్టు పెంచండి పెంచు తగ్గించండి తగ్గించు చేయండి చేయి చెయ్యండి చెయ్యి చేసేయండి సెట్ సేవ్ అప్డేట్`,
].flatMap((words) => wordsOf(plain(words))));

/** What someone else said: "my friend said change my city", "మార్చమన్నాడు". What he said himself is his own word. */
const REPORTED = new RegExp((`(?<!(?:^| )(?:i|i've|i have|maine|मैंने|मैने)(?: (?:already|just|abhi|अभी|pehle|पहले))? )${START}(?:said|says|told|tells|asked|asks|suggested|suggests|wrote|recommended|recommends|insists|thinks|kaha|keh?ta|keh?ti|keh?te|bola|boli|bole|bataya|poocha|pucha|कहा|कहता|कहती|कहते|बोला|बोली|बोले|बताया|पूछा)${END}`
  + `|(?:wants|asked|told|needs) me to${END}|(?:మన్నాడు|మన్నారు|మన్నది|మంటున్నాడు|మంటోంది|మంది|అన్నాడు|అన్నారు|అంది|చెప్పాడు|చెప్పారు|చెప్పింది|అడిగాడు|అడిగింది|mannadu|mannaru|mannadi|annadu|annaru|cheppadu|cheppindi|chepparu)${END}`).normalize('NFC'), 'u');
/** He asks whether it can be done, and wishes for nothing yet. "Can you change it?" is a wish. */
const ASKS_IF = new RegExp((`${START}(?:can|could|may|might|should|shall|must|do|does|will|would|am|kya|क्या) (?:i|we|main|mai|hum|मैं|हम)${END}|${START}(?:whether|how (?:do|can|could|to|would)|is it (?:possible|ok|okay|allowed|better)|what (?:if|happens))${END}|${START}(?:sak(?:ta|ti|te|oon|un)|सकता|सकती|सकूँ|सकूं) (?:hoon|hun|hu|हूँ|हूं)${END}`
  + `|(?:వచ్చా|చ్చా|గలనా|గలమా|కూడదా|మార్చనా|చేయనా|పెంచనా|తగ్గించనా|vachha|vachcha|occha|galana)${END}`).normalize('NFC'), 'u');
/** A clause that speaks of a change and wishes for none. */
export const isNoWish = (clause: string) => REPORTED.test(clause) || ASKS_IF.test(clause);

const IS_VALUE = /^\d+(?:కి|కు|గా)?$/;
/** Every word of the clause is one of the change, of its value or of politeness. `value`: takes the names of cities, diets and foods without a rule out. */
export function everyWordKnown(clause: string, value: (text: string) => string): boolean {
  const own = languageWish(clause)?.rest ?? clause;
  const text = tagged(value(readAmounts(own).text)).replace(new RegExp(`${START}(?:no|without) (?=@|budget)`, 'gu'), ' ').replace(/@\w+/g, ' ');
  return wordsOf(text).every((word) => KNOWN.has(word) || IS_VALUE.test(word) || NUMBER_WORD.test(word));
}
/** An address keeps its words as they are, so only what makes it no address is looked for. */
export const HEDGED = new RegExp(`${START}(?:unless|if|when|until|till|but|not|maybe|perhaps|later|tomorrow|today|tonight|because|agar|lekin|kal|aaj|अगर|लेकिन|कल|आज|కానీ|రేపు|ఈరోజు)${END}`, 'u');
