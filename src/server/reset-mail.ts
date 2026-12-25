import type { AnswerLanguage } from '@/contract/policy';
import { homeUrl, type Mail } from './mail';

export const LINK_MINUTES = 30;
type Words = { subject: string; asked: string; button: string; rules: string; not_you: string };

/** It names nobody: a name is what somebody typed at the sign-up, and could be anything. */
export const RESET_WORDS: Record<Exclude<AnswerLanguage, 'auto'>, Words> = {
  en: {
    subject: 'Set a new password for Twiggy Genie', asked: 'Somebody asked for a new password for your account at Twiggy Genie. This link lets you set one:', button: 'Set a new password',
    rules: `The link works once, for ${LINK_MINUTES} minutes. With the new password you are logged out everywhere, and all your keys for other assistants end.`,
    not_you: 'Was it not you? Then ignore this mail. Nothing has changed.',
  },
  hinglish: {
    subject: 'Twiggy Genie ka naya password set kijiye', asked: 'Kisi ne Twiggy Genie par aapke account ke liye naya password maanga hai. Is link se aap naya password set kar sakte hain:', button: 'Naya password set karo',
    rules: `Yeh link ek hi baar chalega, ${LINK_MINUTES} minute tak. Naye password ke baad aap har jagah se log out ho jaoge, aur doosre assistants ki saari keys band ho jayengi.`,
    not_you: 'Aapne nahi maanga? Toh is mail ko ignore kijiye. Kuch nahi badla hai.',
  },
  hi: {
    subject: 'Twiggy Genie का नया पासवर्ड बनाइए', asked: 'किसी ने Twiggy Genie पर आपके खाते के लिए नया पासवर्ड माँगा है। इस लिंक से आप नया पासवर्ड बना सकते हैं:', button: 'नया पासवर्ड बनाइए',
    rules: `यह लिंक एक ही बार चलेगा, ${LINK_MINUTES} मिनट तक। नए पासवर्ड के बाद आप हर जगह से लॉग आउट हो जाएँगे, और दूसरे असिस्टेंट की सारी कुंजियाँ बंद हो जाएँगी।`,
    not_you: 'आपने नहीं माँगा? तो इस मेल को छोड़ दीजिए। कुछ नहीं बदला है।',
  },
  te: {
    subject: 'Twiggy Genie కొత్త పాస్‌వర్డ్ పెట్టుకోండి', asked: 'Twiggy Genieలో మీ ఖాతాకు కొత్త పాస్‌వర్డ్ కావాలని ఎవరో అడిగారు. ఈ లింక్‌తో కొత్త పాస్‌వర్డ్ పెట్టుకోవచ్చు:', button: 'కొత్త పాస్‌వర్డ్ పెట్టు',
    rules: `ఈ లింక్ ఒక్కసారే, ${LINK_MINUTES} నిమిషాల వరకే పనిచేస్తుంది. కొత్త పాస్‌వర్డ్ పెట్టాక మీరు అన్ని చోట్లా లాగ్ అవుట్ అవుతారు, ఇతర అసిస్టెంట్ల కీలన్నీ ఆగిపోతాయి.`,
    not_you: 'అడిగింది మీరు కాదా? అయితే ఈ మెయిల్‌ను వదిలేయండి. ఏమీ మారలేదు.',
  },
};

/** The token stands behind the #. A browser never sends that part, so it is in no log of a server. */
export const resetLink = (token: string) => `${homeUrl()}/reset#token=${encodeURIComponent(token)}`;

export function resetMail(to: string, token: string, language: AnswerLanguage): Mail {
  const say = RESET_WORDS[language === 'auto' ? 'en' : language];
  const link = resetLink(token);
  return {
    to, subject: say.subject,
    text: [say.asked, link, say.rules, say.not_you].join('\n\n'),
    html: `<div style="font:16px/1.5 sans-serif;max-width:32em"><p>${say.asked}</p><p><a href="${link}">${say.button}</a></p><p>${say.rules}</p><p>${say.not_you}</p></div>`,
  };
}
