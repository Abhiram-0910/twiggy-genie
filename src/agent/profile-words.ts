import { CITIES, type Diet, type Profile } from '@/contract';
import type { AnswerLanguage } from '@/contract/policy';
import type { Language } from './language';
import type { Field } from './profile-wish';
import { foodIn } from './sentences';

type Words = {
  fields: Record<Field, string>;
  diets: Record<Diet, string>;
  none: string;
  /** Said instead of it, because no reading voice gets the old address. */
  old_address: string;
  /** One changed value: the new one and the old one. */
  line: (field: string, now: string, before: string) => string;
  saved: (lines: string) => string;
  /** The language that waits for the same yes. */
  answers: (name: string) => string;
  /** Something is let through that was not before. */
  ask: (lines: string) => string;
  yes_no: [string, string];
  kept: string;
  same: string;
  which: (field: string) => string;
  which_city: string;
  /** Behind a new city or an address without a place on the map. */
  measured: (city: string) => string;
  bill_over: string;
  empty: (cart: string, city: string) => string;
  emptied: string;
  /** Meanwhile another cart stands there, and it can come to him. */
  cart_fits: (city: string) => string;
  not_emptied: (cart: string) => string;
};

const WORDS: Record<Language, Words> = {
  English: {
    fields: { city: 'City', address: 'Address', diet: 'Diet', foods: 'Foods to avoid', budget: 'Budget' },
    diets: { veg: 'vegetarian', jain: 'Jain', eggetarian: 'eggetarian', nonveg: 'non-vegetarian' }, none: 'none', old_address: 'the old one',
    line: (field, now, before) => `${field}: ${now} instead of ${before}.`,
    saved: (lines) => `Saved in your profile. ${lines}`, ask: (lines) => `Shall I save this in your profile? ${lines}`, answers: (name) => `Language of the answers: ${name}.`, yes_no: ['Yes', 'No'],
    kept: 'Your profile stays as it was.', same: 'Your profile says that already.',
    which: (field) => `What shall I save in your profile? ${field}:`, which_city: `I deliver in six cities only: ${CITIES.join(', ')}. Which one shall I save?`,
    measured: (city) => `Arrival times are measured to the middle of ${city} until you set your place on the Profile page.`,
    bill_over: 'The bill from before no longer counts. Ask for a new one when you want to order.',
    empty: (cart, city) => `Your cart is from ${cart} and cannot be delivered in ${city}. Shall I empty the cart?`, emptied: 'Your cart is empty now.', cart_fits: (city) => `Your cart has changed and can be delivered in ${city}, so it stays.`,
    not_emptied: (cart) => `The cart stays. You can order it when your city is ${cart} again.`,
  },
  Hinglish: {
    fields: { city: 'City', address: 'Address', diet: 'Diet', foods: 'Jo nahi khana', budget: 'Budget' },
    diets: { veg: 'veg', jain: 'Jain', eggetarian: 'veg aur anda', nonveg: 'nonveg' }, none: 'kuch nahi', old_address: 'purane',
    line: (field, now, before) => `${field}: ${before} ki jagah ${now}.`,
    saved: (lines) => `Aapki profile mein save ho gaya. ${lines}`, ask: (lines) => `Kya main yeh aapki profile mein save karoon? ${lines}`, answers: (name) => `Jawab ki bhasha: ${name}.`, yes_no: ['Haan', 'Nahi'],
    kept: 'Aapki profile waisi hi hai.', same: 'Aapki profile mein yahi likha hai.',
    which: (field) => `Profile mein kya save karoon? ${field}:`, which_city: `Main sirf chhe shehron mein deliver karta hoon: ${CITIES.join(', ')}. Kaunsa save karoon?`,
    measured: (city) => `Pahunchne ka time ${city} ke beech tak naapa jaata hai, jab tak aap Profile page par apni jagah nahi batate.`,
    bill_over: 'Pehle wala bill ab nahi chalega. Order karna ho to naya bill maangiye.',
    empty: (cart, city) => `Aapka cart ${cart} ka hai aur ${city} mein deliver nahi ho sakta. Kya main cart khaali kar doon?`, emptied: 'Aapka cart ab khaali hai.', cart_fits: (city) => `Aapka cart badal gaya hai aur ${city} mein deliver ho sakta hai, isliye use rehne diya.`,
    not_emptied: (cart) => `Cart waisa hi hai. City phir se ${cart} hone par aap ise order kar sakte hain.`,
  },
  Hindi: {
    fields: { city: 'शहर', address: 'पता', diet: 'आहार', foods: 'जो नहीं खाना', budget: 'बजट' },
    diets: { veg: 'शाकाहारी', jain: 'जैन', eggetarian: 'शाकाहारी और अंडा', nonveg: 'मांसाहारी' }, none: 'कुछ नहीं', old_address: 'पुराने',
    line: (field, now, before) => `${field}: ${before} की जगह ${now}।`,
    saved: (lines) => `आपकी प्रोफ़ाइल में सेव हो गया। ${lines}`, ask: (lines) => `क्या मैं यह आपकी प्रोफ़ाइल में सेव करूँ? ${lines}`, answers: (name) => `जवाब की भाषा: ${name}।`, yes_no: ['हाँ', 'नहीं'],
    kept: 'आपकी प्रोफ़ाइल वैसी ही है।', same: 'आपकी प्रोफ़ाइल में यही लिखा है।',
    which: (field) => `प्रोफ़ाइल में क्या सेव करूँ? ${field}:`, which_city: `मैं सिर्फ़ छह शहरों में डिलीवर करता हूँ: ${CITIES.join(', ')}। कौन सा सेव करूँ?`,
    measured: (city) => `पहुँचने का समय ${city} के बीच तक नापा जाता है, जब तक आप प्रोफ़ाइल पेज पर अपनी जगह नहीं बताते।`,
    bill_over: 'पहले वाला बिल अब नहीं चलेगा। ऑर्डर करना हो तो नया बिल माँगिए।',
    empty: (cart, city) => `आपका कार्ट ${cart} का है और ${city} में डिलीवर नहीं हो सकता। क्या मैं कार्ट ख़ाली कर दूँ?`, emptied: 'आपका कार्ट अब ख़ाली है।', cart_fits: (city) => `आपका कार्ट बदल गया है और ${city} में डिलीवर हो सकता है, इसलिए उसे रहने दिया।`,
    not_emptied: (cart) => `कार्ट वैसा ही है। शहर फिर से ${cart} होने पर आप इसे ऑर्डर कर सकते हैं।`,
  },
  Telugu: {
    fields: { city: 'నగరం', address: 'చిరునామా', diet: 'ఆహారం', foods: 'తినకూడనివి', budget: 'బడ్జెట్' },
    diets: { veg: 'శాకాహారం', jain: 'జైన్', eggetarian: 'శాకాహారం, గుడ్డు', nonveg: 'మాంసాహారం' }, none: 'ఏమీ లేదు', old_address: 'పాతదానికి',
    line: (field, now, before) => `${field}: ${before} బదులు ${now}.`,
    saved: (lines) => `మీ ప్రొఫైల్‌లో సేవ్ చేశాను. ${lines}`, ask: (lines) => `ఇది మీ ప్రొఫైల్‌లో సేవ్ చేయనా? ${lines}`, answers: (name) => `సమాధానాల భాష: ${name}.`, yes_no: ['అవును', 'వద్దు'],
    kept: 'మీ ప్రొఫైల్ మారలేదు.', same: 'మీ ప్రొఫైల్‌లో ఇప్పటికే అలాగే ఉంది.',
    which: (field) => `ప్రొఫైల్‌లో ఏమి సేవ్ చేయాలి? ${field}:`, which_city: `నేను ఆరు నగరాల్లో మాత్రమే డెలివరీ చేస్తాను: ${CITIES.join(', ')}. ఏది సేవ్ చేయాలి?`,
    measured: (city) => `మీరు ప్రొఫైల్ పేజీలో మీ స్థలం చెప్పే వరకు, చేరే సమయం ${city} మధ్య వరకు లెక్కిస్తాను.`,
    bill_over: 'ముందు బిల్లు ఇక చెల్లదు. ఆర్డర్ చేయాలంటే కొత్త బిల్లు అడగండి.',
    empty: (cart, city) => `మీ కార్ట్ ${cart}ది, ${city}లో డెలివరీ కాదు. కార్ట్ ఖాళీ చేయనా?`, emptied: 'మీ కార్ట్ ఇప్పుడు ఖాళీగా ఉంది.', cart_fits: (city) => `మీ కార్ట్ మారింది, ${city}లో డెలివరీ అవుతుంది, కాబట్టి అలాగే ఉంచాను.`,
    not_emptied: (cart) => `కార్ట్ అలాగే ఉంది. మీ నగరం మళ్లీ ${cart} అయినప్పుడు ఆర్డర్ చేయవచ్చు.`,
  },
};
export const LANGUAGE_NAMES: Record<Exclude<AnswerLanguage, 'auto'>, string> = { en: 'English', hi: 'हिन्दी', te: 'తెలుగు', hinglish: 'Hinglish' };
export const profileWords = (language: Language) => WORDS[language];

/** Each field that differs, with its new and its old value. */
export function changedLines(before: Profile, after: Profile, language: Language, aloud = false): string {
  const { fields, diets, none, old_address, line } = WORDS[language];
  const foods = ({ allergens, unlabelled_allergies }: Profile) => [...allergens, ...unlabelled_allergies].map((food) => foodIn(food, language)).join(', ') || none;
  const money = ({ budget }: Profile) => (budget === null ? none : `₹${budget}`);
  const rows: [Field, string, string][] = [
    ['city', after.city, before.city], ['address', after.address?.text ?? none, (aloud && before.address ? old_address : before.address?.text) ?? none], ['diet', diets[after.diet], diets[before.diet]],
    ['foods', foods(after), foods(before)], ['budget', money(after), money(before)],
  ];
  return rows.filter(([, now, old]) => now !== old).map(([field, now, old]) => line(fields[field], now, old)).join(' ');
}
