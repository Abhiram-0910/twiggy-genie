import type { CaseKind, PromisedOrder } from '@/contract';
import type { Report } from './complaint';
import type { Language } from './language';

type Words = {
  /** First, before anything else, when somebody is unwell. */
  ill: string;
  kinds: Record<CaseKind, string>;
  /** "Raita, missing, order of 1:20 pm. Right?" */
  confirm: (what: string, kind: string, time: string) => string;
  order_of: string;
  yes_no: [string, string];
  ask: Record<'dish' | 'order' | 'request', string>;
  not_filed: string;
  /** Behind a decision. */
  disagree: string;
};

const WORDS: Record<Language, Words> = {
  English: {
    ill: 'If you feel unwell or have a reaction, call 112 or a doctor first.',
    kinds: { missing: 'missing', wrong_dish: 'another dish came', request_not_followed: 'request not followed', against_my_rules: 'against your food rules', late: 'too late', other: 'something else was wrong' },
    confirm: (what, kind, time) => `${what}, ${kind}, order of ${time}. Right?`, order_of: 'The whole order', yes_no: ['Yes, report it', 'No'],
    ask: { dish: 'Which dish do you mean?', order: 'Which order do you mean?', request: 'Which request was not followed?' },
    not_filed: 'All right, I reported nothing.', disagree: 'If you see it differently, say "I disagree", and it goes to a person.',
  },
  Hinglish: {
    ill: 'Agar tabiyat kharab hai ya reaction ho raha hai, to pehle 112 ya doctor ko call karein.',
    kinds: { missing: 'nahi aaya', wrong_dish: 'doosri dish aayi', request_not_followed: 'request nahi maani gayi', against_my_rules: 'aapke khane ke niyam ke khilaaf', late: 'bahut der se aaya', other: 'kuch aur galat tha' },
    confirm: (what, kind, time) => `${what}, ${kind}, ${time} ka order. Sahi hai?`, order_of: 'Poora order', yes_no: ['Haan, report karo', 'Nahi'],
    ask: { dish: 'Aap kis dish ki baat kar rahe hain?', order: 'Aap kis order ki baat kar rahe hain?', request: 'Kaunsi request nahi maani gayi?' },
    not_filed: 'Theek hai, maine kuch report nahi kiya.', disagree: 'Agar aap sahmat nahi hain, to "main sahmat nahi hoon" kahiye, phir yeh ek insaan ke paas jaata hai.',
  },
  Hindi: {
    ill: 'अगर तबीयत खराब है या रिएक्शन हो रहा है, तो पहले 112 या डॉक्टर को कॉल करें।',
    kinds: { missing: 'नहीं आया', wrong_dish: 'दूसरी डिश आई', request_not_followed: 'रिक्वेस्ट नहीं मानी गई', against_my_rules: 'आपके खाने के नियमों के ख़िलाफ़', late: 'बहुत देर से आया', other: 'कुछ और गलत था' },
    confirm: (what, kind, time) => `${what}, ${kind}, ${time} का ऑर्डर। सही है?`, order_of: 'पूरा ऑर्डर', yes_no: ['हाँ, रिपोर्ट करो', 'नहीं'],
    ask: { dish: 'आप किस डिश की बात कर रहे हैं?', order: 'आप किस ऑर्डर की बात कर रहे हैं?', request: 'कौन सी रिक्वेस्ट नहीं मानी गई?' },
    not_filed: 'ठीक है, मैंने कुछ रिपोर्ट नहीं किया।', disagree: 'अगर आप सहमत नहीं हैं, तो "मैं सहमत नहीं" कहिए, फिर यह एक इंसान के पास जाता है।',
  },
  Telugu: {
    ill: 'మీకు ఒంట్లో బాగోలేకపోతే లేదా రియాక్షన్ వస్తే, ముందు 112కి లేదా డాక్టర్‌కి కాల్ చేయండి.',
    kinds: { missing: 'రాలేదు', wrong_dish: 'వేరే వంటకం వచ్చింది', request_not_followed: 'అడిగినట్టు చేయలేదు', against_my_rules: 'మీ ఆహార నియమాలకు విరుద్ధం', late: 'చాలా ఆలస్యంగా వచ్చింది', other: 'ఇంకేదో తప్పు జరిగింది' },
    confirm: (what, kind, time) => `${what}, ${kind}, ${time} ఆర్డర్. సరేనా?`, order_of: 'మొత్తం ఆర్డర్', yes_no: ['అవును, రిపోర్ట్ చేయి', 'వద్దు'],
    ask: { dish: 'మీరు ఏ వంటకం గురించి చెబుతున్నారు?', order: 'మీరు ఏ ఆర్డర్ గురించి చెబుతున్నారు?', request: 'మీరు అడిగిన దేన్ని చేయలేదు?' },
    not_filed: 'సరే, నేను ఏమీ రిపోర్ట్ చేయలేదు.', disagree: 'మీరు ఒప్పుకోకపోతే "నేను ఒప్పుకోను" అనండి, అప్పుడు అది ఒక మనిషి దగ్గరకు వెళ్తుంది.',
  },
};
export const caseWords = (language: Language) => WORDS[language];

/** "1:20 pm" in India, with the day when it was not today. */
export function timeOf(order: Pick<PromisedOrder, 'placed_at'>, now: Date): string {
  const at = new Date(order.placed_at);
  const day = (date: Date) => new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short' }).format(date);
  const time = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit', hour12: true }).format(at);
  return day(at) === day(now) ? time : `${day(at)}, ${time}`;
}

/** The dish as the bill has it, with the number when the bill has more than one. */
export function confirmWords(report: Report, order: PromisedOrder, language: Language, now: Date): string {
  const { kinds, confirm, order_of } = WORDS[language];
  const what = report.dish ? `${(report.of ?? 1) > 1 ? `${report.quantity} x ` : ''}${report.dish}` : order_of;
  const request = report.request_id && order.kitchen_requests?.find(({ id }) => id === report.request_id)?.text;
  return confirm(what, request ? `${kinds[report.kind]} (${request})` : kinds[report.kind], timeOf(order, now));
}
