import type { ChatError, ChatErrorCode, ChatQuestion, Order, Receipt, Refusal } from '@/contract';
import { ASK_AGAIN_ABOVE, CHAT_MESSAGES_PER_DAY } from '@/contract/policy';
import { type AskedFood, isUnlabelled, type Open } from '@/domain/guard';
import { withRequestId } from '@/server/fault';
import type { Language } from './language';

type Bill = Pick<Receipt, 'total'> & { items: Pick<Receipt['items'][number], 'name' | 'quantity'>[] };
/** The word for dishes behind their number. */
export const DISHES: Record<Language, string> = { English: 'dishes', Hinglish: 'dishes', Hindi: 'डिश', Telugu: 'వంటకాలు' };
/** "1 Dosa, 2 Lassi". From three dishes on only their number, so that the question stays one line. */
const what = (items: Bill['items'], dishes: string) => (
  items.length > 2 ? `${items.reduce((sum, { quantity }) => sum + quantity, 0)} ${dishes}` : items.map(({ name, quantity }) => `${quantity} ${name}`).join(', ')
);

/** Everything Genie says without a model, in the language of the user. Facts of the receipt itself stay in English. */
type Sentences = {
  /** After "reply in Telugu", already in the new language. `as_spoken`: he took his choice back. */
  language_set: string;
  as_spoken: string;
  placed: string;
  look_again: string;
  new_receipt: string;
  /** The answer of the checkout was lost, so nobody knows yet if the order stands. */
  order_unknown: string;
  here: string;
  /** The one question that a typed yes answers with an order. It always ends the answer, and always names the dishes with their number and the total. */
  closing: (bill: Bill) => string;
  /** Behind half a sentence, when the model broke off. `placed` follows on `cut_off` when the order was placed. */
  cut_off: string;
  cut_off_nothing: string;
  spoken_yes: string;
  food_question: string;
  item_question: string;
  restaurant_missing: (name: string) => string;
  restaurant_question: string;
  unlabelled: (foods: string[]) => ChatQuestion;
  /** What code could not place: foods to leave out, an amount that may be the limit, or both. The order of the answers is fixed, `answerOf` reads them by it. */
  safety: Record<'food' | 'sum' | 'both', (foods: string, sum: number) => { question: string; options: string[] }>;
  /** Stands behind `safety` when the data has no label for a food in it, because then nothing can be left out. */
  only_noted: (foods: string) => string;
  second_yes: (total: number, reasons: string[]) => ChatQuestion;
  /** Which order to cancel. With one open order it asks if that one is meant. The last answer keeps all. */
  which_order: (orders: string[]) => ChatQuestion;
  cancelled: string;
  /** He was asked and wants none cancelled. */
  kept: string;
  /** A wish to the kitchen, and several dishes that it can be for. The last answer means all. */
  which_dish: (wishes: string[], dishes: string[]) => ChatQuestion;
  asked_kitchen: (wishes: string[]) => string;
  /** The kitchen said no. `without`: what it cannot leave out. The first answer cooks, the second cancels. */
  cannot: (requests: { text: string; dish: string; without?: string }[]) => { question: string; options: string[] };
  cooks: string;
  tap_order: string;
  /** Several dishes on the bill have a cheaper one of the same name. */
  which_cheaper: (dishes: string[]) => ChatQuestion;
  swapped: (dish: string, price: number, before: number) => string;
  /** After "raise my budget to 400": what changed, and what did not. */
  limit_set: (sum: number, budget: number | null) => string;
  /** English takes the sentence of the server, which names the dish and the numbers. The other languages have one for each code. */
  refused: Partial<Record<Refusal['code'], string>>;
  errors: Record<ChatErrorCode, string>;
};

const approvalLimit = ASK_AGAIN_ABOVE.toLocaleString('en-IN');

const SENTENCES: Record<Language, Sentences> = {
  English: {
    which_cheaper: (dishes) => ({ kind: 'clarify', question: 'Which one shall I swap for the cheaper dish of the same name?', options: dishes.map((dish) => `The cheaper ${dish}`) }),
    swapped: (dish, price, before) => `Swapped: ${dish} for ₹${price} in place of ₹${before}.`,
    which_dish: (wishes, dishes) => ({ kind: 'clarify', question: `Which dish is that for: ${wishes.join(', ')}?`, options: [...dishes, 'All of them'] }),
    asked_kitchen: (wishes) => `Noted for the kitchen: ${wishes.join(', ')}. It answers after you order and before it cooks.`,
    cannot: (requests) => ({ question: `${requests.map(({ without, text, dish }) => (without ? `The kitchen can't leave out the ${without} in ${dish}.` : `The kitchen can't do "${text}" in ${dish}.`)).join(' ')} Cook it as it is, or cancel?`, options: ['Cook it as it is', 'Cancel the order'] }),
    cooks: 'All right, the kitchen cooks it as it is.',
    tap_order: 'More than one order waits for your answer. Please tap the button at the one you mean.',
    language_set: 'From now on I answer in English, and the page is in English.',
    as_spoken: 'From now on I answer in the language you use.',
    placed: 'Your order is placed. You can follow it here, and cancel it until the kitchen starts.',
    look_again: 'Nothing is ordered yet. Please look at the total once more.',
    new_receipt: 'Here is the new receipt.',
    order_unknown: 'The connection was cut off while I placed the order, so I cannot say if it went through. Check your orders before you try again.',
    here: 'Here is your receipt.',
    closing: ({ items, total }) => `Shall I place the order for ${what(items, DISHES.English)}, ₹${total}?`,
    cut_off: 'My answer was cut off here.',
    cut_off_nothing: 'My answer was cut off here, and nothing was ordered with it.',
    spoken_yes: 'I heard a yes, but nobody read the bill to you, so nothing is ordered yet. Look at the bill and tap the yes button, or say it in full.',
    food_question: 'What do you feel like eating?',
    item_question: 'Which dish do you want to change?',
    restaurant_missing: (name) => `I couldn’t find “${name}” in your city.`,
    restaurant_question: 'Which restaurant did you mean?',
    unlabelled: (foods) => ({ kind: 'clarify', question: `The data does not label ${foods.join(' or ')}, so I cannot check any dish for it. Shall I go on anyway?`, options: ['Go on', 'Stop'] }),
    safety: {
      food: (foods) => ({ question: `Should I leave out everything with ${foods}?`, options: ['Yes, leave it out', 'No, it’s fine'] }),
      sum: (_, sum) => ({ question: `Is ₹${sum} the most for the whole order?`, options: ['Yes, the most', 'No, it isn’t'] }),
      both: (foods, sum) => ({ question: `Should I leave out everything with ${foods}, and is ₹${sum} the most for the whole order?`, options: ['Yes to both', `Only leave out ${foods}`, `Only at most ₹${sum}`, 'No to both'] }),
    },
    only_noted: (foods) => `The data does not label ${foods}, so I can only write it on the bill and not check a dish for it.`,
    cancelled: 'That order is cancelled.',
    kept: 'Nothing was cancelled.',
    which_order: (orders) => ({ kind: 'clarify', question: orders.length > 1 ? 'Which order should I cancel?' : 'Should I cancel this order?', options: [...orders, 'Cancel none'] }),
    limit_set: (sum, budget) => `The limit for this order is ₹${sum} now.${budget !== null && budget < sum ? ` Your profile still says ₹${budget}, so above that I ask you a second time.` : ''}`,
    second_yes: (_total, reasons) => ({ kind: 'second_yes', question: `Nothing is ordered yet. ${reasons.join(' ')} Order it anyway?`, options: ['Yes', 'No'] }),
    refused: { CART_CHANGED: 'The cart, a price or the profile changed after the last receipt, so nothing was ordered.', CANNOT_CANCEL: 'That order can no longer be cancelled.' },
    errors: {
      DAILY_LIMIT: `You have used your ${CHAT_MESSAGES_PER_DAY} messages for today. Search, cart and order still work by hand.`,
      CHAT_BUSY: 'Genie is still working on your last message. Please wait a moment.',
      RECEIPT_OUTDATED: 'That receipt is no longer the newest one, so nothing was ordered. Look at the last receipt, or ask for a new one.',
      MODEL_UNAVAILABLE: 'Genie cannot answer right now. Search, cart and order still work by hand.',
      TIME_LIMIT: 'That took too long, so Genie stopped. Your cart may have changed. Please try again.',
      STEP_LIMIT: 'Genie did not finish within its steps. Your cart may have changed. Please try again.',
      TEMPORARY_ERROR: 'Something went wrong on our side. Please try again.',
    },
  },
  Hinglish: {
    which_cheaper: (dishes) => ({ kind: 'clarify', question: 'Kaunsi dish ki jagah usi naam ki sasti dish loon?', options: dishes.map((dish) => `${dish} sasta wala`) }),
    swapped: (dish, price, before) => `Badal diya: ${dish}, ₹${before} ki jagah ₹${price} mein.`,
    which_dish: (wishes, dishes) => ({ kind: 'clarify', question: `Yeh kis dish ke liye hai: ${wishes.join(', ')}?`, options: [...dishes, 'Sab ke liye'] }),
    asked_kitchen: (wishes) => `Kitchen ke liye likh diya: ${wishes.join(', ')}. Order ke baad aur pakaane se pehle kitchen jawab degi.`,
    cannot: (requests) => ({ question: `Kitchen yeh nahi kar sakti: ${requests.map(({ text, dish }) => `${text} (${dish})`).join(', ')}. Waise hi banayein ya cancel karein?`, options: ['Waise hi banao', 'Order cancel karo'] }),
    cooks: 'Theek hai, kitchen ise waise hi banayegi.',
    tap_order: 'Ek se zyada order aapke jawab ka intezaar kar rahe hain. Jis order ki baat hai, uska button dabaiye.',
    language_set: 'Ab se main Hinglish mein jawab dunga. Page English mein rahega.',
    as_spoken: 'Ab se main usi bhasha mein jawab dunga jo aap bolenge.',
    placed: 'Aapka order ho gaya. Aap ise yahin track kar sakte hain, aur kitchen shuru hone tak cancel bhi kar sakte hain.',
    look_again: 'Abhi kuch order nahi hua. Total ek baar phir dekh lijiye.',
    new_receipt: 'Yeh nayi receipt hai.',
    order_unknown: 'Order karte waqt connection kat gaya, isliye main nahi bata sakta ki order hua ya nahi. Dobara try karne se pehle apne orders dekh lijiye.',
    here: 'Yeh aapki receipt hai.',
    closing: ({ items, total }) => `Kya main ${what(items, DISHES.Hinglish)} ka order kar doon, ₹${total}?`,
    cut_off: 'Mera jawab yahin kat gaya.',
    cut_off_nothing: 'Mera jawab yahin kat gaya, aur isse kuch order nahi hua.',
    spoken_yes: 'Maine aapki haan suni, par bill aapko padhkar nahi sunaya gaya, isliye abhi kuch order nahi hua. Bill dekhkar yes button tap kijiye, ya poora boliye.',
    food_question: 'Aaj kya khane ka mann hai?',
    item_question: 'Kaunsi dish badalni hai?',
    restaurant_missing: (name) => `Aapke shehar mein “${name}” nahi mila.`,
    restaurant_question: 'Aapka matlab kaunsa restaurant tha?',
    unlabelled: (foods) => ({ kind: 'clarify', question: `Data mein ${foods.join(' ya ')} ka label nahi hai, isliye main koi dish iske liye check nahi kar sakta. Phir bhi aage badhoon?`, options: ['Aage badho', 'Ruko'] }),
    safety: {
      food: (foods) => ({ question: `Kya main ${foods} wali har cheez chhod doon?`, options: ['Haan, chhod do', 'Nahi, chalega'] }),
      sum: (_, sum) => ({ question: `Kya poore order ke liye ₹${sum} hi sabse zyada hai?`, options: ['Haan, isse zyada nahi', 'Nahi, aisa nahi hai'] }),
      both: (foods, sum) => ({ question: `Kya main ${foods} wali har cheez chhod doon, aur kya poore order ke liye ₹${sum} hi sabse zyada hai?`, options: ['Dono haan', `Sirf ${foods} chhod do`, `Sirf ₹${sum} tak`, 'Dono nahi'] }),
    },
    only_noted: (foods) => `Data mein ${foods} ka label nahi hai, isliye main ise sirf bill par likh sakta hoon, kisi dish mein check nahi kar sakta.`,
    cancelled: 'Woh order cancel ho gaya.',
    kept: 'Kuch cancel nahi hua.',
    which_order: (orders) => ({ kind: 'clarify', question: orders.length > 1 ? 'Kaunsa order cancel karoon?' : 'Kya main yeh order cancel kar doon?', options: [...orders, 'Koi cancel mat karo'] }),
    limit_set: (sum, budget) => `Is order ki limit ab ₹${sum} hai.${budget !== null && budget < sum ? ` Aapki profile mein ab bhi ₹${budget} hai, isliye usse upar main dobara poochunga.` : ''}`,
    second_yes: (total) => ({ kind: 'second_yes', question: `Abhi kuch order nahi hua. Total ₹${total} hai, jo aapke budget ya ₹${approvalLimit} se zyada hai. Phir bhi order karoon?`, options: ['Haan', 'Nahi'] }),
    refused: {
      CANNOT_CANCEL: 'Woh order ab cancel nahi ho sakta.',
      CART_EMPTY: 'Aapka cart khaali hai, isliye bill nahi ban sakta.',
      ALLERGEN_CONFLICT: 'Cart mein aisi dish hai jisme woh cheez hai jo aap nahi kha sakte, isliye order nahi hua.',
      DIET_CONFLICT: 'Cart mein aisi dish hai jo aapki diet mein nahi aati, isliye order nahi hua.',
      OVER_LIMIT: 'Yeh aapki bataayi hui price limit se zyada hai, isliye order nahi hua.',
      TOO_SLOW: 'Yeh aapke bataaye hue time mein nahi pahunchega, isliye order nahi hua.',
      RESTAURANT_CLOSED: 'Yeh restaurant abhi band hai aur order nahi leta.',
      OUT_OF_AREA: 'Yeh restaurant aapke shehar mein nahi hai.',
      CART_CHANGED: 'Receipt ke baad cart, price ya profile badal gaya, isliye order nahi hua.',
      CONFIRMATION_EXPIRED: 'Receipt ka time khatam ho gaya, isliye order nahi hua.',
    },
    errors: {
      DAILY_LIMIT: `Aaj ke ${CHAT_MESSAGES_PER_DAY} messages poore ho gaye. Search, cart aur order haath se ab bhi chalte hain.`,
      CHAT_BUSY: 'Genie abhi aapke pichhle message par kaam kar raha hai. Thoda rukiye.',
      RECEIPT_OUTDATED: 'Yeh receipt ab sabse nayi nahi hai, isliye kuch order nahi hua. Aakhri receipt dekhiye, ya nayi maangiye.',
      MODEL_UNAVAILABLE: 'Genie abhi jawab nahi de pa raha. Search, cart aur order haath se ab bhi chalte hain.',
      TIME_LIMIT: 'Isme bahut time lag gaya, isliye Genie ruk gaya. Cart badla ho sakta hai. Phir se try kijiye.',
      STEP_LIMIT: 'Genie apne steps mein kaam poora nahi kar paya. Cart badla ho sakta hai. Phir se try kijiye.',
      TEMPORARY_ERROR: 'Hamari taraf kuch gadbad ho gayi. Phir se try kijiye.',
    },
  },
  Hindi: {
    which_cheaper: (dishes) => ({ kind: 'clarify', question: 'किस डिश की जगह उसी नाम की सस्ती डिश लूँ?', options: dishes.map((dish) => `${dish} सस्ता वाला`) }),
    swapped: (dish, price, before) => `बदल दिया: ${dish}, ₹${before} की जगह ₹${price} में।`,
    which_dish: (wishes, dishes) => ({ kind: 'clarify', question: `यह किस डिश के लिए है: ${wishes.join(', ')}?`, options: [...dishes, 'सभी के लिए'] }),
    asked_kitchen: (wishes) => `रसोई के लिए लिख दिया: ${wishes.join(', ')}। ऑर्डर के बाद और पकाने से पहले रसोई जवाब देगी।`,
    cannot: (requests) => ({ question: `रसोई यह नहीं कर सकती: ${requests.map(({ text, dish }) => `${text} (${dish})`).join(', ')}। वैसे ही बनाएँ या रद्द करें?`, options: ['वैसे ही बनाओ', 'ऑर्डर रद्द करो'] }),
    cooks: 'ठीक है, रसोई इसे वैसे ही बनाएगी।',
    tap_order: 'एक से ज़्यादा ऑर्डर आपके जवाब का इंतज़ार कर रहे हैं। जिस ऑर्डर की बात है, उसका बटन दबाइए।',
    language_set: 'अब से मैं हिंदी में जवाब दूँगा, और पेज भी हिंदी में है।',
    as_spoken: 'अब से मैं उसी भाषा में जवाब दूँगा जो आप बोलेंगे।',
    placed: 'आपका ऑर्डर हो गया। आप इसे यहीं देख सकते हैं, और रसोई शुरू होने तक रद्द भी कर सकते हैं।',
    look_again: 'अभी कुछ ऑर्डर नहीं हुआ। कुल रकम एक बार फिर देख लीजिए।',
    new_receipt: 'यह नई रसीद है।',
    order_unknown: 'ऑर्डर करते समय कनेक्शन कट गया, इसलिए मैं नहीं बता सकता कि ऑर्डर हुआ या नहीं। दोबारा कोशिश करने से पहले अपने ऑर्डर देख लीजिए।',
    here: 'यह आपकी रसीद है।',
    closing: ({ items, total }) => `क्या मैं ${what(items, DISHES.Hindi)} का ऑर्डर कर दूँ, ₹${total}?`,
    cut_off: 'मेरा जवाब यहीं कट गया।',
    cut_off_nothing: 'मेरा जवाब यहीं कट गया, और इससे कुछ ऑर्डर नहीं हुआ।',
    spoken_yes: 'मैंने आपकी हाँ सुनी, पर बिल आपको पढ़कर नहीं सुनाया गया, इसलिए अभी कुछ ऑर्डर नहीं हुआ। बिल देखकर बटन दबाइए, या पूरा बोलिए।',
    food_question: 'आज क्या खाने का मन है?',
    item_question: 'आप कौन सी डिश बदलना चाहते हैं?',
    restaurant_missing: (name) => `आपके शहर में “${name}” नहीं मिला।`,
    restaurant_question: 'आपका मतलब किस रेस्टोरेंट से था?',
    unlabelled: (foods) => ({ kind: 'clarify', question: `डेटा में ${foods.join(' या ')} का लेबल नहीं है, इसलिए मैं किसी डिश को इसके लिए जाँच नहीं सकता। फिर भी आगे बढ़ूँ?`, options: ['आगे बढ़ो', 'रुको'] }),
    safety: {
      food: (foods) => ({ question: `क्या मैं ${foods} वाली हर चीज़ छोड़ दूँ?`, options: ['हाँ, छोड़ दो', 'नहीं, चलेगा'] }),
      sum: (_, sum) => ({ question: `क्या पूरे ऑर्डर के लिए ₹${sum} ही सबसे ज़्यादा है?`, options: ['हाँ, इससे ज़्यादा नहीं', 'नहीं, ऐसा नहीं है'] }),
      both: (foods, sum) => ({ question: `क्या मैं ${foods} वाली हर चीज़ छोड़ दूँ, और क्या पूरे ऑर्डर के लिए ₹${sum} ही सबसे ज़्यादा है?`, options: ['दोनों हाँ', `सिर्फ़ ${foods} छोड़ दो`, `सिर्फ़ ₹${sum} तक`, 'दोनों नहीं'] }),
    },
    only_noted: (foods) => `डेटा में ${foods} का लेबल नहीं है, इसलिए मैं इसे सिर्फ़ बिल पर लिख सकता हूँ, किसी डिश में जाँच नहीं सकता।`,
    cancelled: 'वह ऑर्डर रद्द हो गया।',
    kept: 'कुछ भी रद्द नहीं हुआ।',
    which_order: (orders) => ({ kind: 'clarify', question: orders.length > 1 ? 'कौन सा ऑर्डर रद्द करूँ?' : 'क्या मैं यह ऑर्डर रद्द कर दूँ?', options: [...orders, 'कोई रद्द मत करो'] }),
    limit_set: (sum, budget) => `इस ऑर्डर की सीमा अब ₹${sum} है।${budget !== null && budget < sum ? ` आपकी प्रोफ़ाइल में अब भी ₹${budget} है, इसलिए उससे ऊपर मैं दोबारा पूछूँगा।` : ''}`,
    second_yes: (total) => ({ kind: 'second_yes', question: `अभी कुछ ऑर्डर नहीं हुआ। कुल ₹${total} है, जो आपके बजट या ₹${approvalLimit} से ज़्यादा है। फिर भी ऑर्डर करूँ?`, options: ['हाँ', 'नहीं'] }),
    refused: {
      CANNOT_CANCEL: 'वह ऑर्डर अब रद्द नहीं हो सकता।',
      CART_EMPTY: 'आपका कार्ट ख़ाली है, इसलिए बिल नहीं बन सकता।',
      ALLERGEN_CONFLICT: 'कार्ट में ऐसी डिश है जिसमें वह चीज़ है जो आप नहीं खा सकते, इसलिए ऑर्डर नहीं हुआ।',
      DIET_CONFLICT: 'कार्ट में ऐसी डिश है जो आपके खान-पान के नियम में नहीं आती, इसलिए ऑर्डर नहीं हुआ।',
      OVER_LIMIT: 'यह आपकी बताई हुई कीमत की सीमा से ज़्यादा है, इसलिए ऑर्डर नहीं हुआ।',
      TOO_SLOW: 'यह आपके बताए हुए समय में नहीं पहुँचेगा, इसलिए ऑर्डर नहीं हुआ।',
      RESTAURANT_CLOSED: 'यह रेस्टोरेंट अभी बंद है और ऑर्डर नहीं लेता।',
      OUT_OF_AREA: 'यह रेस्टोरेंट आपके शहर में नहीं है।',
      CART_CHANGED: 'रसीद के बाद कार्ट, दाम या प्रोफ़ाइल बदल गई, इसलिए ऑर्डर नहीं हुआ।',
      CONFIRMATION_EXPIRED: 'रसीद का समय खत्म हो गया, इसलिए ऑर्डर नहीं हुआ।',
    },
    errors: {
      DAILY_LIMIT: `आज के ${CHAT_MESSAGES_PER_DAY} संदेश पूरे हो गए। खोज, कार्ट और ऑर्डर हाथ से अब भी चलते हैं।`,
      CHAT_BUSY: 'Genie अभी आपके पिछले संदेश पर काम कर रहा है। थोड़ा रुकिए।',
      RECEIPT_OUTDATED: 'यह रसीद अब सबसे नई नहीं है, इसलिए कुछ ऑर्डर नहीं हुआ। आखिरी रसीद देखिए, या नई माँगिए।',
      MODEL_UNAVAILABLE: 'Genie अभी जवाब नहीं दे पा रहा। खोज, कार्ट और ऑर्डर हाथ से अब भी चलते हैं।',
      TIME_LIMIT: 'इसमें बहुत समय लग गया, इसलिए Genie रुक गया। कार्ट बदला हो सकता है। फिर से कोशिश कीजिए।',
      STEP_LIMIT: 'Genie अपने चरणों में काम पूरा नहीं कर पाया। कार्ट बदला हो सकता है। फिर से कोशिश कीजिए।',
      TEMPORARY_ERROR: 'हमारी तरफ़ कुछ गड़बड़ हो गई। फिर से कोशिश कीजिए।',
    },
  },
  Telugu: {
    which_cheaper: (dishes) => ({ kind: 'clarify', question: 'ఏ వంటకానికి బదులు అదే పేరున్న చవకైనది తీసుకోను?', options: dishes.map((dish) => `${dish} చవకైనది`) }),
    swapped: (dish, price, before) => `మార్చాను: ${dish}, ₹${before} బదులు ₹${price}.`,
    which_dish: (wishes, dishes) => ({ kind: 'clarify', question: `ఇది ఏ వంటకం కోసం: ${wishes.join(', ')}?`, options: [...dishes, 'అన్నిటికీ'] }),
    asked_kitchen: (wishes) => `వంటగది కోసం రాశాను: ${wishes.join(', ')}. ఆర్డర్ తర్వాత, వండే ముందు వంటగది జవాబు ఇస్తుంది.`,
    cannot: (requests) => ({ question: `వంటగది ఇది చేయలేదు: ${requests.map(({ text, dish }) => `${text} (${dish})`).join(', ')}. అలాగే వండమంటారా, రద్దు చేయాలా?`, options: ['అలాగే వండండి', 'ఆర్డర్ రద్దు చేయండి'] }),
    cooks: 'సరే, వంటగది దాన్ని అలాగే వండుతుంది.',
    tap_order: 'ఒకటి కంటే ఎక్కువ ఆర్డర్లు మీ జవాబు కోసం ఎదురుచూస్తున్నాయి. మీరు చెప్పే ఆర్డర్ దగ్గర ఉన్న బటన్ నొక్కండి.',
    language_set: 'ఇక నుంచి తెలుగులో సమాధానం ఇస్తాను, పేజీ కూడా తెలుగులో ఉంటుంది.',
    as_spoken: 'ఇక నుంచి మీరు మాట్లాడే భాషలోనే సమాధానం ఇస్తాను.',
    placed: 'మీ ఆర్డర్ అయింది. దీన్ని ఇక్కడే చూడవచ్చు, వంట మొదలయ్యే వరకు రద్దు కూడా చేయవచ్చు.',
    look_again: 'ఇంకా ఏమీ ఆర్డర్ కాలేదు. మొత్తం ధర మరోసారి చూడండి.',
    new_receipt: 'ఇది కొత్త రసీదు.',
    order_unknown: 'ఆర్డర్ చేస్తుండగా కనెక్షన్ తెగిపోయింది, కాబట్టి ఆర్డర్ అయిందో లేదో చెప్పలేను. మళ్లీ ప్రయత్నించే ముందు మీ ఆర్డర్లు చూడండి.',
    here: 'ఇది మీ రసీదు.',
    closing: ({ items, total }) => `${what(items, DISHES.Telugu)} ఆర్డర్ చేయనా, ₹${total}?`,
    cut_off: 'నా జవాబు ఇక్కడే ఆగిపోయింది.',
    cut_off_nothing: 'నా జవాబు ఇక్కడే ఆగిపోయింది, దీనితో ఏమీ ఆర్డర్ కాలేదు.',
    spoken_yes: 'మీ అవును విన్నాను, కానీ బిల్లు మీకు చదివి వినిపించలేదు, కాబట్టి ఇంకా ఏమీ ఆర్డర్ కాలేదు. బిల్లు చూసి బటన్ నొక్కండి, లేదా పూర్తిగా చెప్పండి.',
    food_question: 'ఈ రోజు ఏం తినాలని ఉంది?',
    item_question: 'మీరు ఏ వంటకాన్ని మార్చాలనుకుంటున్నారు?',
    restaurant_missing: (name) => `మీ నగరంలో “${name}” కనిపించలేదు.`,
    restaurant_question: 'మీరు ఏ రెస్టారెంట్ గురించి అడిగారు?',
    unlabelled: (foods) => ({ kind: 'clarify', question: `డేటాలో ${foods.join(' లేదా ')} గురించి లేబుల్ లేదు, కాబట్టి ఏ వంటకాన్నీ దాని కోసం తనిఖీ చేయలేను. అయినా కొనసాగించనా?`, options: ['కొనసాగించు', 'ఆపు'] }),
    safety: {
      food: (foods) => ({ question: `${foods} ఉన్నవన్నీ వదిలేయనా?`, options: ['అవును, వదిలేయండి', 'లేదు, పర్వాలేదు'] }),
      sum: (_, sum) => ({ question: `మొత్తం ఆర్డర్‌కు ₹${sum} మించకూడదా?`, options: ['అవును, మించకూడదు', 'లేదు, అలా కాదు'] }),
      both: (foods, sum) => ({ question: `${foods} ఉన్నవన్నీ వదిలేయనా, మొత్తం ఆర్డర్ ₹${sum} మించకూడదా?`, options: ['రెండూ అవును', `${foods} మాత్రమే వదిలేయండి`, `₹${sum} లోపు మాత్రమే`, 'రెండూ కాదు'] }),
    },
    only_noted: (foods) => `డేటాలో ${foods} గురించి లేబుల్ లేదు, కాబట్టి దాన్ని బిల్లుపై రాయగలను అంతే, ఏ వంటకంలోనూ తనిఖీ చేయలేను.`,
    cancelled: 'ఆ ఆర్డర్ రద్దు అయింది.',
    kept: 'ఏదీ రద్దు కాలేదు.',
    which_order: (orders) => ({ kind: 'clarify', question: orders.length > 1 ? 'ఏ ఆర్డర్‌ను రద్దు చేయాలి?' : 'ఈ ఆర్డర్‌ను రద్దు చేయనా?', options: [...orders, 'ఏదీ రద్దు చేయకు'] }),
    limit_set: (sum, budget) => `ఈ ఆర్డర్ పరిమితి ఇప్పుడు ₹${sum}.${budget !== null && budget < sum ? ` మీ ప్రొఫైల్‌లో ఇంకా ₹${budget} ఉంది, కాబట్టి దాని పైన మళ్లీ అడుగుతాను.` : ''}`,
    second_yes: (total) => ({ kind: 'second_yes', question: `ఇంకా ఏమీ ఆర్డర్ కాలేదు. మొత్తం ₹${total}, ఇది మీ బడ్జెట్ లేదా ₹${approvalLimit} కంటే ఎక్కువ. అయినా ఆర్డర్ చేయనా?`, options: ['అవును', 'వద్దు'] }),
    refused: {
      CANNOT_CANCEL: 'ఆ ఆర్డర్‌ను ఇక రద్దు చేయలేరు.',
      CART_EMPTY: 'మీ కార్ట్ ఖాళీగా ఉంది, కాబట్టి బిల్లు తయారు కాదు.',
      ALLERGEN_CONFLICT: 'కార్ట్‌లో మీరు తినకూడనిది ఉన్న వంటకం ఉంది, కాబట్టి ఆర్డర్ కాలేదు.',
      DIET_CONFLICT: 'కార్ట్‌లో మీ ఆహార నియమానికి సరిపోని వంటకం ఉంది, కాబట్టి ఆర్డర్ కాలేదు.',
      OVER_LIMIT: 'ఇది మీరు చెప్పిన ధర పరిమితి కంటే ఎక్కువ, కాబట్టి ఆర్డర్ కాలేదు.',
      TOO_SLOW: 'ఇది మీరు చెప్పిన సమయంలోపు రాదు, కాబట్టి ఆర్డర్ కాలేదు.',
      RESTAURANT_CLOSED: 'ఈ రెస్టారెంట్ ఇప్పుడు మూసి ఉంది, ఆర్డర్లు తీసుకోదు.',
      OUT_OF_AREA: 'ఈ రెస్టారెంట్ మీ నగరంలో లేదు.',
      CART_CHANGED: 'రసీదు తర్వాత కార్ట్, ధర లేదా ప్రొఫైల్ మారింది, కాబట్టి ఆర్డర్ కాలేదు.',
      CONFIRMATION_EXPIRED: 'రసీదు సమయం అయిపోయింది, కాబట్టి ఆర్డర్ కాలేదు.',
    },
    errors: {
      DAILY_LIMIT: `ఈ రోజు ${CHAT_MESSAGES_PER_DAY} సందేశాలు అయిపోయాయి. వెతకడం, కార్ట్, ఆర్డర్ చేతితో ఇప్పటికీ పనిచేస్తాయి.`,
      CHAT_BUSY: 'Genie ఇంకా మీ ముందు సందేశంపై పనిచేస్తోంది. కొంచెం ఆగండి.',
      RECEIPT_OUTDATED: 'ఈ రసీదు ఇప్పుడు కొత్తది కాదు, కాబట్టి ఏమీ ఆర్డర్ కాలేదు. చివరి రసీదు చూడండి, లేదా కొత్తది అడగండి.',
      MODEL_UNAVAILABLE: 'Genie ఇప్పుడు జవాబు ఇవ్వలేకపోతోంది. వెతకడం, కార్ట్, ఆర్డర్ చేతితో ఇప్పటికీ పనిచేస్తాయి.',
      TIME_LIMIT: 'చాలా సమయం పట్టింది, కాబట్టి Genie ఆగింది. కార్ట్ మారి ఉండవచ్చు. మళ్లీ ప్రయత్నించండి.',
      STEP_LIMIT: 'Genie తన దశల్లో పని పూర్తి చేయలేదు. కార్ట్ మారి ఉండవచ్చు. మళ్లీ ప్రయత్నించండి.',
      TEMPORARY_ERROR: 'మా వైపు ఏదో పొరపాటు జరిగింది. మళ్లీ ప్రయత్నించండి.',
    },
  },
};

export const sentencesIn = (language: Language) => SENTENCES[language];
/** Why the server refused, in the language of the user. */
/** The last button of `which_order`, in whichever language the question stood. */
export const cancelsNone = (message: string) => LANGUAGES.some((language) => SENTENCES[language].which_order([]).options!.at(-1) === message.trim());
export const refusalIn = (language: Language, { code, message }: Refusal) => SENTENCES[language].refused[code] ?? message;

const NO_RETRY: ChatErrorCode[] = ['DAILY_LIMIT', 'RECEIPT_OUTDATED'];
const FOOD_NAMES: Record<Language, Record<AskedFood, string>> = {
  English: { peanut: 'peanut', tree_nut: 'tree nuts', dairy: 'dairy', gluten: 'gluten', egg: 'egg', soy: 'soy', shellfish: 'shellfish', sesame: 'sesame', mustard: 'mustard', fish: 'fish' },
  Hinglish: { peanut: 'moongfali', tree_nut: 'kaju-badam jaise nuts', dairy: 'doodh (dairy)', gluten: 'gluten', egg: 'anda', soy: 'soya', shellfish: 'jhinga (shellfish)', sesame: 'til (sesame)', mustard: 'sarson', fish: 'machhli' },
  Hindi: { peanut: 'मूँगफली', tree_nut: 'काजू-बादाम जैसे नट्स', dairy: 'दूध (डेयरी)', gluten: 'ग्लूटेन', egg: 'अंडा', soy: 'सोया', shellfish: 'झींगा (शेलफ़िश)', sesame: 'तिल', mustard: 'सरसों', fish: 'मछली' },
  Telugu: { peanut: 'పల్లీలు', tree_nut: 'జీడిపప్పు, బాదం వంటి నట్స్', dairy: 'పాలు (డెయిరీ)', gluten: 'గ్లూటెన్', egg: 'గుడ్డు', soy: 'సోయా', shellfish: 'రొయ్యలు (షెల్‌ఫిష్)', sesame: 'నువ్వులు', mustard: 'ఆవాలు', fish: 'చేపలు' },
};
/** A food that Genie asks about, by its name in this language. Any other word stays as the user said it. */
export const foodIn = (food: string, language: Language) => (food in FOOD_NAMES[language] ? FOOD_NAMES[language][food as AskedFood] : food.replaceAll('_', ' '));
const OR: Record<Language, string> = { English: ' or ', Hinglish: ' ya ', Hindi: ' या ', Telugu: ' లేదా ' };
/** The question about what code could not place. The smallest open amount is asked first. */
export function safetyQuestion({ allergens, sums }: Open, language: Language): ChatQuestion {
  const kind = allergens.length && sums.length ? 'both' : sums.length ? 'sum' : 'food';
  const named = (foods: AskedFood[]) => foods.map((food) => FOOD_NAMES[language][food]).join(OR[language]);
  const { question, options } = SENTENCES[language].safety[kind](named(allergens), Math.min(...sums));
  const noted = allergens.filter(isUnlabelled);
  return { kind: 'clarify', question: noted.length ? `${SENTENCES[language].only_noted(named(noted))} ${question}` : question, options };
}
export const LANGUAGES = Object.keys(SENTENCES) as Language[];

/** `request` is the id under which the server logged the fault. */
export function chatError(code: ChatErrorCode, language: Language = 'English', request?: string): ChatError {
  const text = SENTENCES[language].errors[code];
  return { code, message: request ? withRequestId(text, request) : text, can_retry: !NO_RETRY.includes(code) };
}

/** What the kitchen cannot do, with the two answers. The page and the chat ask it in the same words. */
export function kitchenAsks({ kitchen_requests = [] }: Pick<Order, 'kitchen_requests'>, language: Language) {
  const refused = kitchen_requests.filter(({ answer }) => answer === 'cannot');
  return sentencesIn(language).cannot(refused.map(({ text, dish, kind }) => ({ text, dish, ...(kind === 'leave_out' && /^no /i.test(text) && { without: text.slice(3) }) })));
}
