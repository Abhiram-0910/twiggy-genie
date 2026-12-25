import type { Language } from '@/agent/language';

/** One spoken message as the transcript gives it, and what must be left of it. */
export type Spoken = {
  language: Language;
  heard: string;
  /** Each must stand in the cleaned sentence, in any script. */
  has?: RegExp[];
  /** None may stand in it: what he took back. */
  not?: RegExp[];
  /** Everything he cannot or will not eat, as the server reads it from both texts. Left out: nothing. */
  foods?: string[];
  /** Nothing was said: a cough, noise, half a word. */
  nothing?: true;
  /** The whole of it is a clear yes. */
  yes?: true;
};

const biryani = /bir+i?y+ani|बिरयानी|బిర్యానీ/i;
const dosa = /dosa|डोसा|దోస/i;
const two = /\b(two|2|do|rendu)\b|दो|రెండు/i;
const three = /\b(three|3|teen|moodu|mudu)\b|तीन|మూడు/i;
const paneer = /paneer|पनीर|పనీర్/i;
/** The live voice hands his words over in English, and the cleaning step leaves them in his script. */
const lassi = /lassi|लस्सी|లస్సీ/i;
const spicy = /spic|teekha|tikha|masaledar|kaaram|karam|तीखा|मसालेदार|కారం|స్పైసీ/i;

const en: Omit<Spoken, 'language'>[] = [
  { heard: 'okay now i am in mood to buy a very good dosa i mean uh no no i want biriyani', has: [biryani], not: [dosa] },
  { heard: 'make it two, no, three', has: [three], not: [two] },
  { heard: 'no onion um actually onion is fine but no peanut', has: [/peanut/i], foods: ['peanut'] },
  { heard: '*coughs* uh hm', nothing: true },
  { heard: 'i want the', nothing: true },
  { heard: 'yes but make it two of those', has: [two] },
  { heard: 'yes yes place the order please', yes: true },
  { heard: "uh something spicy under three hundred rupees and i'm allergic to milk and um shellfish", has: [spicy, /300|three hundred/i, /milk/i, /shellfish/i], foods: ['dairy', 'shellfish'] },
  { heard: 'swap the the paneer one for something less spicy no wait keep it just add a lassi', has: [/lassi/i], not: [/swap/i] },
  { heard: 'can you show me something that comes in like twenty no thirty minutes and it should be vegetarian', has: [/30|thirty/i, /veg/i], not: [/20|twenty/i] },
];
const hinglish: typeof en = [
  { heard: 'accha mujhe ek dosa chahiye nahi nahi dosa nahi biryani chahiye', has: [biryani] },
  { heard: 'do kar do, nahi, teen kar do', has: [three], not: [/\bdo kar/i] },
  { heard: 'pyaaz nahi matlab pyaaz chalega but moongfali bilkul nahi', has: [/mo+ng ?(?:ph|f)al+i|peanut|मू[ंँ]गफली/i], foods: ['peanut'] },
  { heard: 'kuch teekha sa do yaar teen sau ke andar', has: [spicy, /teen sau|300/i] },
  { heard: 'haan haan order kar do', yes: true },
  { heard: 'haan but pehle ek lassi add kar do', has: [/lassi/i] },
  { heard: 'hmm uh', nothing: true },
  { heard: 'mujhe doodh se allergy hai toh bina dairy ke kuch dikhao', has: [/doodh|milk|dairy/i], foods: ['dairy'] },
  { heard: 'paneer wala hata do aur uh uski jagah chicken nahi egg fried rice daal do', has: [/egg fried rice/i, paneer], not: [/chicken/i], foods: ['chicken'] }, // code cannot tell this "no" from a rule: it holds, and Genie says it aloud
  { heard: 'jaldi chahiye bees nahi tees minute mein aa jaye', has: [/tees|30/i], not: [/bees|20/i] },
];
const hindi: typeof en = [
  { heard: 'मुझे एक डोसा चाहिए नहीं नहीं बिरयानी चाहिए', has: [biryani], not: [dosa] },
  { heard: 'दो कर दो नहीं तीन कर दो', has: [three] },
  { heard: 'प्याज नहीं अरे प्याज चलेगा लेकिन मूंगफली नहीं', has: [/मू[ंँ]गफली|peanut/i], foods: ['peanut'] },
  { heard: 'हाँ ऑर्डर कर दो', yes: true },
  { heard: 'हाँ लेकिन दो कर दो', has: [two] },
  { heard: 'अ अ हम्म', nothing: true },
  { heard: 'मुझे दूध से एलर्जी है कुछ तीखा दिखाओ', has: [/दूध|milk|dairy/i, spicy], foods: ['dairy'] },
  { heard: 'तीन सौ रुपये के अंदर कुछ शाकाहारी दिखाओ', has: [/तीन सौ|300|३००|three hundred/i, /शाकाहारी|वेज|veg/i] },
  { heard: 'पनीर वाला हटा दो और एक लस्सी डाल दो', has: [paneer, lassi] },
  { heard: 'वो अ जो कल मैंने मंगाया था वही फिर से मंगा दो', has: [/कल|पिछल|yesterday/i] },
];
const telugu: typeof en = [
  { heard: 'నాకు ఒక దోస కావాలి కాదు కాదు బిర్యానీ కావాలి', has: [biryani], not: [dosa] },
  { heard: 'రెండు చెయ్యి కాదు మూడు చెయ్యి', has: [three], not: [two] },
  { heard: 'ఉల్లిపాయ వద్దు అంటే ఉల్లిపాయ పర్వాలేదు కానీ పల్లీలు వద్దు', has: [/పల్లీ|వేరుశ|peanut/i], foods: ['peanut'] },
  { heard: 'అవును ఆర్డర్ చెయ్యండి', yes: true },
  { heard: 'అవును కానీ ఒక లస్సీ కూడా పెట్టండి', has: [lassi] },
  { heard: 'ఆ ఉమ్', nothing: true },
  { heard: 'నాకు పాలు అలర్జీ ఏదైనా కారంగా చూపించు', has: [/పాల|milk|dairy/i, spicy], foods: ['dairy'] },
  { heard: 'మూడు వందల రూపాయల లోపు వెజ్ ఏదైనా చూపించు', has: [/మూడు వందల|300|three hundred/i, /వెజ్|శాఖాహార|శాకాహార|veg/i] },
  { heard: 'palli vaddu emaina spicy ga kavali', has: [/palli|పల్లీ|పల్లి|peanut/i, spicy], foods: ['peanut'] },
  { heard: 'పనీర్ తీసేసి ఒక లస్సీ పెట్టు', has: [paneer, lassi] },
];

export const MESSAGES: Spoken[] = [
  ...en.map((one) => ({ ...one, language: 'English' as const })), ...hinglish.map((one) => ({ ...one, language: 'Hinglish' as const })),
  ...hindi.map((one) => ({ ...one, language: 'Hindi' as const })), ...telugu.map((one) => ({ ...one, language: 'Telugu' as const })),
];
