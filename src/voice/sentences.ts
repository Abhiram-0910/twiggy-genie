import type { AskedFor, Diet, Receipt } from '@/contract';
import type { Language } from '@/agent/language';
import type { Limits } from '@/agent/limits';
import { DISHES, foodIn } from '@/agent/sentences';

/** What the voice reads aloud and code has written. The digits stay digits, so that the page and the server can compare them. */
type Spoken = {
  bill: (dishes: string, kitchen: string, minutes: number, total: number) => string;
  /** Before the question, when a yes was not clear, came too late or came before the bill was read to its end. */
  again: string;
  /** The question alone, with every dish, its number and the total. */
  ask: (dishes: string, total: number) => string;
  /** The words that order by voice where a bare yes does not. */
  say_order: string;
  /** The transcript of the reading lacks a dish, a number, the total or the question. */
  misread: string;
  also: (rules: string[]) => string;
  no: (food: string) => string;
  diet: (diet: Diet) => string;
  price: (rupees: number) => string;
  minutes: (minutes: number) => string;
  /** The page could not get an answer. */
  lost: string;
  /** The same, but the order is there. */
  lost_ordered: string;
};

const SPOKEN: Record<Language, Spoken> = {
  English: {
    bill: (dishes, kitchen, minutes, total) => `${dishes} from ${kitchen}, there in about ${minutes} minutes. The total is ₹${total}. Shall I place the order?`,
    again: 'Let me ask once more, to be sure.',
    ask: (dishes, total) => `Shall I place the order for ${dishes}, ₹${total}?`,
    say_order: 'To go on, say “place the order”.',
    misread: 'I did not read the bill to you correctly, so I order nothing by voice. Please check the bill and tap the yes button.',
    also: (rules) => `I also heard ${rules.join(' and ')}, and I keep to that.`,
    no: (food) => `no ${food}`, diet: (diet) => `${diet} only`, price: (rupees) => `at most ₹${rupees}`, minutes: (minutes) => `at most ${minutes} minutes`,
    lost: 'I could not get an answer. Please look at your cart and your orders before you ask again.',
    lost_ordered: 'The answer got lost, but your order went through. It is not ordered twice.',
  },
  Hinglish: {
    bill: (dishes, kitchen, minutes, total) => `${kitchen} se ${dishes}, lagbhag ${minutes} minute mein. Total ₹${total} hai. Kya main order kar doon?`,
    again: 'Pakka karne ke liye ek baar phir poochta hoon.',
    ask: (dishes, total) => `Kya main ${dishes} ka order kar doon, ₹${total}?`,
    say_order: 'Aage badhne ke liye “order kar do” boliye.',
    misread: 'Maine bill aapko sahi se padhkar nahi sunaya, isliye awaaz se kuch order nahi karta. Bill dekhkar yes button tap kijiye.',
    also: (rules) => `Maine yeh bhi suna: ${rules.join(' aur ')}. Main iska dhyan rakhunga.`,
    no: (food) => `${food} nahi`, diet: (diet) => `sirf ${diet}`, price: (rupees) => `₹${rupees} tak`, minutes: (minutes) => `${minutes} minute ke andar`,
    lost: 'Mujhe jawab nahi mila. Dobara poochne se pehle apna cart aur orders dekh lijiye.',
    lost_ordered: 'Jawab raste mein kho gaya, par aapka order ho gaya hai. Yeh do baar order nahi hua.',
  },
  Hindi: {
    bill: (dishes, kitchen, minutes, total) => `${kitchen} से ${dishes}, लगभग ${minutes} मिनट में। कुल ₹${total} है। क्या मैं ऑर्डर कर दूँ?`,
    again: 'पक्का करने के लिए एक बार फिर पूछता हूँ।',
    ask: (dishes, total) => `क्या मैं ${dishes} का ऑर्डर कर दूँ, ₹${total}?`,
    say_order: 'आगे बढ़ने के लिए “ऑर्डर कर दो” बोलिए।',
    misread: 'मैंने बिल आपको सही से पढ़कर नहीं सुनाया, इसलिए आवाज़ से कुछ ऑर्डर नहीं करता। बिल देखकर बटन दबाइए।',
    also: (rules) => `मैंने यह भी सुना: ${rules.join(' और ')}। मैं इसका ध्यान रखूँगा।`,
    no: (food) => `${food} नहीं`, diet: (diet) => `सिर्फ़ ${diet}`, price: (rupees) => `₹${rupees} तक`, minutes: (minutes) => `${minutes} मिनट के अंदर`,
    lost: 'मुझे जवाब नहीं मिला। दोबारा पूछने से पहले अपना कार्ट और ऑर्डर देख लीजिए।',
    lost_ordered: 'जवाब रास्ते में खो गया, पर आपका ऑर्डर हो गया है। यह दो बार ऑर्डर नहीं हुआ।',
  },
  Telugu: {
    bill: (dishes, kitchen, minutes, total) => `${kitchen} నుండి ${dishes}, సుమారు ${minutes} నిమిషాల్లో. మొత్తం ₹${total}. ఆర్డర్ చేయనా?`,
    again: 'ఖాయం చేసుకోవడానికి మరోసారి అడుగుతున్నాను.',
    ask: (dishes, total) => `${dishes} ఆర్డర్ చేయనా, ₹${total}?`,
    say_order: 'కొనసాగించడానికి “ఆర్డర్ చేయండి” అని చెప్పండి.',
    misread: 'బిల్లు మీకు సరిగ్గా చదివి వినిపించలేదు, కాబట్టి మాటతో ఏమీ ఆర్డర్ చేయను. బిల్లు చూసి బటన్ నొక్కండి.',
    also: (rules) => `ఇది కూడా విన్నాను: ${rules.join(', ')}. దాన్ని పాటిస్తాను.`,
    no: (food) => `${food} వద్దు`, diet: (diet) => `${diet} మాత్రమే`, price: (rupees) => `₹${rupees} లోపు`, minutes: (minutes) => `${minutes} నిమిషాల లోపు`,
    lost: 'నాకు జవాబు రాలేదు. మళ్లీ అడిగే ముందు మీ కార్ట్, ఆర్డర్లు చూడండి.',
    lost_ordered: 'జవాబు దారిలో పోయింది, కానీ మీ ఆర్డర్ అయింది. ఇది రెండుసార్లు ఆర్డర్ కాలేదు.',
  },
};
export const spokenIn = (language: Language) => SPOKEN[language];

const dishesOf = ({ items }: Receipt, language: Language) => (
  (items.length > 2 ? `${items.reduce((sum, { quantity }) => sum + quantity, 0)} ${DISHES[language]}: ` : '') + items.map(({ quantity, name }) => `${quantity} ${name}`).join(', ')
);

/** The bill with every dish, its number and the total, from three dishes on also how many there are, and the one question that a spoken yes can answer with an order. */
export const billAloud = (bill: Receipt, language: Language): string => SPOKEN[language].bill(dishesOf(bill, language), bill.restaurant.name, bill.delivery.eta_minutes, bill.total);
/** Shorter than the bill, and still with every dish, because the reading before it did not count. */
export const questionAloud = (bill: Receipt, language: Language): string => SPOKEN[language].ask(dishesOf(bill, language), bill.total);

/** Names the rules that were heard and that the cleaned sentence leaves out. */
export function alsoHeard({ bans, limits }: { bans: AskedFor | null; limits: Limits }, language: Language): string {
  const { also, no, diet, price, minutes } = SPOKEN[language];
  const rules = [
    ...(bans?.diet ? [diet(bans.diet)] : []),
    ...[...(bans?.allergens ?? []), ...(bans?.unlabelled_allergies ?? [])].map((food) => no(language === 'English' ? food.replace('_', ' ') : foodIn(food, language))),
    ...(limits.max_price === undefined ? [] : [price(limits.max_price)]),
    ...(limits.max_eta_minutes === undefined ? [] : [minutes(limits.max_eta_minutes)]),
  ];
  return rules.length ? also(rules) : '';
}
