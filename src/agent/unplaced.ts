import type { Allergen, Cart } from '@/contract';
import { catalog } from '@/server/catalog';
import { CITY_ALIASES } from '../../data/twiggy_genie_v1/labels';
import { ALLERGIC, ALLERGY_AFTER, allergensOf, BEFORE, END, FILLER, foodsIn, JOINED, NOT_AFTER, OR, SPEAKS, START, tagged, WISHES } from './bans';
import { withoutCuisines } from './cuisines';
import { limitSums } from './limits';
import { plain } from './plain';
import { readAmounts, sumsIn } from './quantity';

/*
 * What code cannot place, it asks about (D256). The ways to describe an allergy are endless, so nothing here looks for them. A message that
 * names one of the seven labelled allergens is either covered by a rule, denied in clear words, or a wish. A wish is recognised by the
 * opposite of a search: every other word of the message must be an ordinary word of an order. One word that is not, and code asks.
 */

const wordsOf = (text: string) => text.match(/[\p{L}\p{M}\p{N}']+/gu) ?? [];
/** The words with which people order. No word may stand here that can turn a food into a warning: no "not", "but", "too", "also", "over", "makes". */
const ORDINARY = new Set([
  // English
  `a an the some any something anything i i'm i'd i'll i've im we we'd me us my our you your it its this that these those them he she they his her their one ones who which what how much many when where
  is are am be was there here for of to in on at with from by and or so then now if as like want wants wanted need needs would could can may will shall let let's lets have having get give bring send
  order orders ordering add put make take try find show see look looking search recommend suggest choose pick buy love loves craving crave fancy mood please pls plz hi hello hey dear genie thanks thank ok okay yes sure
  today tonight tomorrow evening morning afternoon night day late early lunch dinner breakfast brunch snack snacks supper meal meals food foods dish dishes plate plates portion portions serving servings piece pieces bowl bowls
  cup glass box pack side sides starter starters main mains dessert desserts drink drinks curry gravy sauce bread naan naans roti rotis korma kofta pulao lassi kheer raita pizza burger pasta sandwich wrap cake shake icecream rice item items thing kind type style
  spicy spicier spiciest mild milder hot cold light lighter heavy rich crispy crunchy creamy cheesy cheesier buttery garlicky sweet sour salty savoury savory tangy soft fresh healthy healthier filling warm warming tasty tastier delicious yummy good better nice great best
  cheap cheaper cheapest expensive affordable fast faster fastest quick quicker quickest quickly soon asap nearest closest near nearby rated rating top popular famous favourite favorite classic simple plain homely authentic
  restaurant restaurants place places kitchen cafe address flat floor phone call number home office house hostel work party birthday celebration guests guest friends friend family wife husband mother father mom mum dad son daughter kid kids children brother sister everyone all both people person persons per each every
  under below within less least most max maximum limit budget price prices total cost costs costing rupees rupee rs inr minutes minute min mins hour hours half
  veg vegetarian nonveg non jain vegan eggetarian pure strictly only just really very extra more double triple lot lots little bit few couple another same usual again different similar
  first second third last next arrives arrive arriving reach reaches deliver delivery delivered come comes ready hungry starving option options available possible menu cart bill receipt
  two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty thirty forty fourty fifty sixty seventy eighty ninety dozen hundred thousand`,
  // The kitchen, in each script. The names of the data stand in CATALOG as well, in Latin letters only.
  `choice choices chutney pickle papad achar gravy stuffed tandoori tandoor kadhai karahi handi matar mutter palak gobi bhindi baingan rajma chana chickpea chickpeas lentil lentils methi malai kofte jalfrezi vindaloo tawa kulcha phulka
  chapati chapathi parotta kothu pongal vadai bonda pesarattu uttapam appam puttu avial rasam pakora pakoda bhajiya samosa kachori cutlet momo momos chowmein hakka ramen spring rolls kebab kabab kababs shawarma falafel hummus wraps burgers pizzas
  fries nuggets wings popcorn toast omelette scrambled boiled poached fried grilled roasted baked steamed smoked crisp juicy tender sizzling waffle waffles pancake pancakes pudding halwa barfi laddu ladoo jalebi rabri kulfi falooda icecream ice cream
  coffee tea chai juice smoothie shakes soda water mango banana strawberry vanilla caramel honey ginger tomato potato potatoes corn capsicum pepper lime mint coriander basil vegetable vegetables veggies veggie fruit fruits thick thin loaded homemade style`,
  `आलू भाजी भटूरे भेल बाउल ब्राउनी चाट चेट्टीनाड चिक्की चिली चिल्ली चॉकलेट छोले कॉम्बो कस्टर्ड दाबेली दम फ्रूट फ्राई ग्रिल्ड गुलाब जामुन हक्का हैदराबादी जीरा जोश काठी खिचड़ी लेमन मक्खनी मंचूरियन मेदु मिलेट मैसूर पानी पाओ पराठे
  पूरी रसमलाई रवा रोगन सांभर सेजवान शेजवान स्पेशल स्प्राउट्स टिक्की उपमा वडा कढ़ाही कड़ाई चटनी अचार पापड़ भरवां तंदूरी तड़का कोफ्ता गोभी भिंडी बैंगन राजमा चना मेथी कुल्चा चपाती समोसा पकौड़ा पकोड़े कचौड़ी मोमो मोमोज कबाब पिज़्ज़ा पिज्जा बर्गर सैंडविच पास्ता
  हलवा बर्फी लड्डू जलेबी कुल्फी आइसक्रीम चाय कॉफी जूस शेक केक गरमागरम करारा क्रिस्पी देसी रेस्टोरेंट`,
  `కడాయి కఢాయి మఖనీ బటర్ ఆలూ భాజీ చాట్ చెట్టినాడ్ చిక్కీ చిల్లీ చాక్లెట్ ఛోలే కాంబో కస్టర్డ్ దబేలీ దాల్ పప్పు దమ్ ఫ్రూట్ ఫ్రై గ్రిల్డ్ గులాబ్ జామూన్ హక్కా హైదరాబాదీ జీరా జోష్ కాఠీ కిచిడీ లెమన్ మంచూరియన్ మెదు మిల్లెట్ మైసూర్ పానీ పూరీ పరాఠా
  పరోటా పావ్ రసమలై రవ్వ రోల్ రోగన్ సాంబార్ సలాడ్ షెజ్వాన్ స్పెషల్ థాలీ ఉప్మా వడలు దోసె దోసెలు ఇడ్లీలు చట్నీ పచ్చడి పచ్చళ్ళు అప్పడం తందూరీ కోఫ్తా గోబీ బెండకాయ వంకాయ రాజ్మా శనగలు చపాతీ సమోసా పకోడీ బజ్జీ మోమోస్ కబాబ్ పిజ్జా బర్గర్ శాండ్‌విచ్ పాస్తా
  హల్వా లడ్డు జిలేబీ కుల్ఫీ ఐస్‌క్రీమ్ టీ కాఫీ జ్యూస్ షేక్ కేక్ పులావ్ ఖీర్ పాయసం పెసరట్టు పొంగల్ రసం కూరగాయల అన్నం రెస్టారెంట్`,
  // Hinglish
  `mujhe mujhko mera mere meri hum hume humko hamare main mai mein aap aapke bhai bhaiya yaar ji kuch kuchh koi ek do teen char chaar paanch panch chhe saat aath nau das sau chahiye chahie chaiye chahte chahta chahti khana khaana khane khaunga khaungi khilao pila piyunga
  hai hain hoon hun ho hoga mann dil kar karo kardo karna karke de dedo dena dijiye do mangwa mangwao mangwana mangao mangana manga bhejo bhej lao laao la dikhao dikha batao bata wala wale wali ka ke ki ko pe par aur ya toh to phir fir abhi aaj raat subah shaam dopahar kal
  jaldi garam thanda teekha tikha theekha teekhi meetha halka namkeen accha acha achha achchha badhiya mast swadisht sasta sabse zyada jyada kam thoda thodi thode bahut bohot andar tak ghar liye bhookh bhook lagi logon log dost doston sirf bas haan please zara wahi phirse
  kaunsa kaunsi kitna kitne kitne minute mint rupaye rupay shakahari hazaar hazar dedh dhai sadhe saadhe bees tees chalis chaalis pachas pachaas pachees sattar assi nabbe`,
  // Telugu in Latin letters
  `naku naaku maku maaku nenu memu kavali kaavali kavaali oka okati rendu moodu mudu nalugu aidu ivvu ivvandi pettu pettandi cheyyi cheyi cheyandi cheyyandi teppinchu teppinchandi pampandi chupinchu chupinchandi emaina edaina edo konchem baga chala
  karam kaaram kaaranga spicy ga theepi teepi vedi vediga challaga manchi ruchiga ippudu ivala eeroju ratri madhyahnam lopu lopala nimishallo nimishalu vanda vandala iravai muppai nalabhai yabhai yaabhai rupayalu rupayala tinali tinalani undi bhojanam andi mariyu leda inkoti inka tho to`,
  // Hindi
  `मुझे मुझको मेरा मेरे मेरी हम हमें हमको हमारे मैं आप भाई यार जी कुछ कोई एक दो तीन चार पाँच पांच छह सात आठ नौ दस सौ चाहिए चाहिये चाहता चाहती खाना खाने खाऊँगा खाऊंगा खाऊँगी खिलाओ है हैं हूँ हूं हो मन दिल कर करो करना कीजिए करें दे दो देना दीजिए मंगवा मँगवा मंगवाओ मँगवाओ मंगाओ मंगाना भेजो भेज भेजिए भेजना लाओ ला लाइए
  दिखाओ दिखाइए बताओ वाला वाले वाली का के की को पर में और या तो फिर अभी आज रात सुबह शाम दोपहर कल जल्दी गरम गर्म ठंडा तीखा तीखी मसालेदार चटपटा मीठा मीठी हल्का नमकीन अच्छा अच्छी अच्छे बढ़िया मस्त स्वादिष्ट सस्ता सस्ती सबसे ज़्यादा ज्यादा कम थोड़ा थोड़ी बहुत अंदर तक घर लिए भूख लगी लोगों लोग दोस्त दोस्तों सिर्फ़ सिर्फ बस हाँ हां
  प्लीज प्लीज़ कृपया ज़रा वही कौन कौनसा कितना कितने हज़ार हजार डेढ़ ढाई साढ़े बीस पच्चीस तीस चालीस पचास साठ सत्तर अस्सी नब्बे मिनट रुपये रुपए रूपये रु शाकाहारी वेज ऑर्डर आर्डर डिश प्लेट डाल बिरयानी बिरियानी टिक्का मसाला डोसा दोसा करी चावल फ्राइड राइस नान रोटी पराठा कढ़ाई कड़ाही कोरमा पुलाव लस्सी खीर रायता सूप सलाद नूडल्स रोल पाव भाजी इडली वड़ा दाल सब्ज़ी सब्जी थाली मखनी शाही मटर पालक भुर्जी एक्स्ट्रा`,
  // Telugu
  `నాకు మాకు నేను మేము మా నా కావాలి కావాలండి ఒక ఒకటి రెండు మూడు నాలుగు ఐదు ఆరు వంద వందల ఇవ్వు ఇవ్వండి పెట్టు పెట్టండి చేయి చెయ్యి చేయండి చెయ్యండి తెప్పించు తెప్పించండి పంపండి పంపు చూపించు చూపించండి చూపించవా ఏదైనా ఏదో కొంచెం బాగా చాలా కారం కారంగా తీపి వేడి వేడిగా చల్లగా మంచి రుచిగా స్పైసీ స్పైసీగా ఇప్పుడు ఈ ఈరోజు రోజు వెయ్యి వేల ఇరవై ముప్పై నలభై యాభై అరవై డెబ్బై ఎనభై తొంభై
  రాత్రి మధ్యాహ్నం ఉదయం సాయంత్రం లోపు లోపల కంటే తక్కువ ఎక్కువ ధరలో నిమిషాల్లో నిమిషాలు నిమిషాల రూపాయలు రూపాయల రూ తినాలి తినాలని ఉంది ఉన్న భోజనం అండి దయచేసి ప్లీజ్ మరియు లేదా ఇంకోటి ఇంకా ఆర్డర్ వెజ్ శాఖాహారం శాకాహారి బిర్యానీ దోస దోశ మసాలా కర్రీ కూర రైస్ ఫ్రైడ్ ఇడ్లీ వడ లస్సీ టిక్కా నాన్ రోటీ నూడిల్స్ సూప్ ఉన్నాయా ఉందా`,
].flatMap((words) => wordsOf(plain(words))));

/** Words of taste and of liking (D291). None of them alone turns a warning into a wish: one other unknown word still leads to the question. */
for (const word of wordsOf(plain(`taste tastes flavour flavours flavor flavors smell aroma creaminess richness texture part enjoy enjoying adore bill what's
  swad swaad khushboo khushbu pasand पसंद स्वाद खुशबू बिल दिखा ग्रेवी
  ruchi ishtam vaasana vasana రుచి ఇష్టం వాసన బిల్లు గ్రేవీ కలిపిన బాగుంటుంది బాగుంది`))) ORDINARY.add(word);

/** Words of the data: "tikka", "makhani", "Chaat Hub". Their English plural too. */
const CATALOG = new Set([...catalog.dishes, ...catalog.restaurants, ...catalog.restaurants.map(({ city, cuisine }) => ({ name: `${city} ${cuisine}` })), ...Object.keys(CITY_ALIASES).map((name) => ({ name }))]
  .flatMap(({ name }) => wordsOf(plain(name))).filter((word) => /\p{L}/u.test(word)));
/** "No, a dosa please": what stands behind the no is an order and no reason for the no. */
export const isPlainOrder = (text: string) => wordsOf(tagged(plain(withoutCuisines(text))).replace(/@\w+/g, ' ')).every(isOrdinary);
const isOrdinary = (word: string) => ORDINARY.has(word) || CATALOG.has(word) || CATALOG.has(word.replace(/e?s$/, '')) || /^\d*[1-9]\d*(?:am|pm|k)?$/.test(word);
/** The kinds of dishes: "tikka", "biryani". Beside one of them a food is a part of the dish that is wished for. */
const DISHES = new Set(catalog.dishes.flatMap(({ name }) => wordsOf(plain(name))).filter((word) => /\p{L}/u.test(word) && !foodsIn(tagged(word)).length));

/** Phrases that hold a "no" or a "not" and still say nothing about a food. */
const HARMLESS = [
  '(?:make it )?(?:not|nothing|\\p{L}+n\'t|dont) (?:make (?:it|that|them) )?(?:too|very|so|that|overly|be too)? ?(?:spicy|hot|heavy|oily|sweet|expensive|costly|far|late)', '(?:not|no|nothing) (?:more|over|above|costlier)(?: than)?(?= (?:₹|rs|\\d))',
  '(?:do not|don\'t|dont|never) ask (?:me )?(?:again|anymore|any ?more|anything)(?: for (?:anything|this))?', 'no (?:rush|hurry|problem|worries|issues?)(?! with)', '(?:less|lower|cheaper|more|faster|sooner) than(?= (?:₹|rs|\\d))', 'less (?:spicy|oily|sweet|hot)', '(?:also|bhi|kooda) (?=(?:add|get|give|want|bring|order|i want|i need)(?!\\p{L}))',
  // Somebody corrects a wish while speaking: "a dosa, no no, I want biryani".
  `(?:no,? no|nahi+n?,? nahi+n?|arre nahi+n?|नहीं,? नहीं|కాదు,? కాదు),? (?=(?:\\p{L}+ ){0,2}(?:i |we |give|get|make|chahiye|चाहिए|కావాలి|\\p{L}+ (?:chahiye|चाहिए|కావాలి)))`,
  '(?:um+|uh+|(?<!(?:the|an) )er+|hmm+|i mean|you know|no,? wait|matlab|मतलब|అంటే)(?!\\p{L})',
].map((words) => new RegExp(`${START}(?:${words})`, 'gu'));
/** Praise in the present: "butter is my favourite", "paneer sounds perfect". "Was" is missing on purpose, because then something has happened since. */
const PRAISED = new RegExp(`(@\\w+(?: (?:[@#]\\w+|${[...DISHES].join('|')}))*) (?:is|are|sounds?|looks?|smells?|tastes?) (?:(?:my|a|the|so|just|really|very|absolutely) )*(?:favou?rite|perfect|great|good|lovely|wonderful|delicious|tasty|yummy|nice|amazing|best)${END}`, 'gu');
/** "The smell of butter makes me hungry": the one thing that a food may do to somebody here. */
const HUNGRY = new RegExp(`${START}(?:makes me (?:so |very )?hungry|(?:se )?(?:meri |mujhe )?bhookh (?:(?:aur|bhi) )*(?:badh (?:jaati|jati) hai|lagti hai)|(?:से )?(?:मेरी |मुझे )?भूख (?:(?:और|भी) )*(?:बढ़ जाती है|लगती है)|(?:వస్తే )?(?:నాకు )?ఆకలి (?:ఇంకా )?(?:పెరుగుతుంది|వేస్తుంది))${END}`.normalize('NFC'), 'gu');
/** "Not this, not this, that one please": the message begins with the dish that he takes back. Only a dish without a food that is asked about, and only before a wish. */
const TAKEN_BACK = new RegExp(`^ ?(?:(?:naku|mujhe|muje|humko|నాకు|मुझे|i want|give me) )?(?:(?:ek|oka|a|एक|ఒక) )?(?:${[...DISHES].join('|')}|डोसा|दोसा|बिरयानी|इडली|वड़ा|రోటీ|దోస|దోశ|బిర్యానీ|ఇడ్లీ|వడ)(?: (?:kavali|chahiye|चाहिए|కావాలి))?(?:,? (?:nahi+n?|kaadu|kadu|नहीं|కాదు))+,? (?=(?:(?!nahi|नहीं|kaadu|vaddu|కాదు|వద్దు)[\\p{L}\\p{M}@_]+ ){1,5}(?:chahiye|kavali|चाहिए|కావాలి))`, 'u');
/** Says about a food that there is no allergy, or that it may come. */
const FINE = [
  `(?:${START}(?:not|no|never|without)|n't)(?: \\p{L}+){0,2} ${SPEAKS}(?: (?:to|of|from|with|against))?(?: ${FILLER}@\\w+(?: ?(?:${JOINED}|${OR}) ?@\\w+)*)?`,
  `${START}no @\\w+ ${SPEAKS}`, `(?:@\\w+ (?:se |ki |से |की )?)?${SPEAKS} (?:nahi+n?|नहीं|नही|ledu|లేదు)(?: (?:hai|है))?`,
  `(?:${START}(?:i|we) can (?:have|eat|drink) )${FILLER}@\\w+`,
  `@\\w+ (?:is |are )(?:fine|ok|okay|no problem|allowed)(?: (?:for|with) (?:me|us))?(?= ?(?:$|[.,;!]))`,
].map((words) => new RegExp(words, 'gu'));
/** Here the food is what the sentence speaks about, not what it asks for: "milk is", "doodh se", "anything but milk". */
const SUBJECT = new RegExp(`@\\w+(?: \\p{L}+)? (?:is|are|am|was|were|does|did|have|has|had|and (?:i|me)|(?!for |with |and |near |to give )\\p{L}+ (?:me|us|my)|to me|se|से|పడ[\\p{L}\\p{M}]*)${END}|${START}(?:but|except|besides) (?:the |any |for )?@`, 'u');
/** The whole message asks what is in a dish: "does it have butter?", "kya isme doodh hai?". Genie answers from the data. One more word and it is no such question. */
const ASKS_WHAT = new RegExp(`^(?:(?:does|do|is|are) (?:it|this|that|they|these|there|(?:the |this |that )(?:dish|(?:[@\\p{L}_]+ ){0,2}[@\\p{L}_]+)) ?(?:have|contain|include|come with|made with)? ?(?:any |some )?@\\w+(?: or @\\w+)*(?: in (?:it|this|that|there))?`
  + `|(?:(?:kya|क्या) )?(?:(?:isme|ismein|is me|is mein|usme|इसमें|इस में) )(?:(?:kya|क्या) )?@\\w+ (?:hai|hain|hota hai|है|हैं)(?: (?:kya|क्या))?|(?:indulo|deenilo|ఇందులో|దీనిలో|దీంట్లో) @\\w+ (?:unda|undha|untunda|unnaya|ఉందా|ఉంటుందా|ఉన్నాయా))[ ?]*$`, 'u');
const QUESTION_WORDS = new Set(['do', 'does', 'contain', 'include', 'any', 'made', 'kya', 'isme', 'ismein', 'usme', 'hota', 'क्या', 'इसमें', 'इस', 'indulo', 'deenilo', 'unda', 'undha', 'untunda', 'unnaya', 'ఇందులో', 'దీనిలో', 'దీంట్లో', 'ఉంటుందా']);
const NUMBERED = /[₹\d]/;
const EDITS = `(?:swap|switch|replace|change|exchange|remove|drop|delete|take|out|off|instead|keep|for|the|one|hata|hatao|hatana|nikal|nikalo|badal|badlo|jagah|uski|iski|do|dena|daal|dal|aur|हटा|हटाओ|निकाल|बदल|जगह|తీసేసి|తీసేయి|తీసేయండి|తీసి|మార్చు|మార్చండి|బదులు)`;
const EDIT_WORDS = new Set(EDITS.slice(3, -1).split('|'));

type Known = {
  /** Allergens that a rule covers already, or that the user has answered about in this chat. */
  held: Allergen[];
  /** What Genie said last. After "any allergies?" the word "milk" alone is an answer and no wish. */
  last?: string;
  cart?: Pick<Cart, 'items'>;
};

/** Of a tagged text: the phrases about foods that a rule covers are taken out, so that their "no" is not left standing beside another food. */
function withoutHeld(text: string, held: Allergen[]): { text: string; warned: boolean } {
  const isHeld = (food: string) => { const found = allergensOf(food); return found.every((allergen) => held.includes(allergen)); };
  const marked = text.replace(/@(\w+)/g, (tag, food: string) => (isHeld(food) ? (allergensOf(food).length ? '#h' : '#u') : tag));
  let warned = false;
  // A part of the message that names only foods under a rule says why, in whatever words.
  const parts = marked.split(/(?<=[.,;!?।])|(?=(?<!\p{L})(?:but|lekin|magar|लेकिन|मगर|కానీ)(?!\p{L}))/u).map((part) => {
    if (part.includes('@') || !part.includes('#h')) return part;
    // "Paneer tikka without peanuts" beside nothing else names no other allergen here, so nothing of it is needed.
    warned = true;
    return ' ';
  });
  const food = '#[hu]';
  const list = `${food}(?: ?(?:${JOINED}|${OR}) ?(?:no )?${food})*`;
  const rest = parts.join('').replace(new RegExp(`(?:${START}(?:i have |have |has |with )?(?:an? |my )?(?:${BEFORE}|${ALLERGIC}) ${FILLER}${list}|${list} ?(?:wala |wali |wale |bhi |ko |se |से )?(?:${NOT_AFTER}|${ALLERGY_AFTER})(?: (?:hai|है|ఉంది|undi))?)${END}`, 'gu'), () => { warned = true; return ' '; });
  return { text: rest.replace(/^ ?(?:but|lekin|magar|लेकिन|मगर|కానీ)(?!\p{L})/u, ' '), warned };
}

/** Labelled allergens that the message names, and that are neither under a rule nor denied nor part of a wish. */
export function unplacedFoods(message: string, { held, last = '', cart }: Known): Allergen[] {
  const whole = tagged(plain(withoutCuisines(message)));
  const open = (text: string) => [...new Set(foodsIn(text).flatMap(allergensOf))].filter((allergen) => !held.includes(allergen));
  if (!open(whole).length || (ASKS_WHAT.test(whole) && wordsOf(whole.replace(/@\w+/g, ' ')).every((word) => isOrdinary(word) || QUESTION_WORDS.has(word)))) return [];
  // "Not to milk" denies only where the sentence speaks of an allergy.
  const speaks = new RegExp(SPEAKS, 'u').test(whole);
  const denied = [...FINE, ...(speaks ? [new RegExp(`${START}not to @\\w+(?: ?(?:${JOINED}|${OR}) ?@\\w+)*`, 'gu')] : [])].reduce((rest, words) => rest.replace(words, ' '), whole);
  const { text, warned } = withoutHeld(denied, held);
  const asked = open(text);
  if (!asked.length) return [];

  const calm = HARMLESS.reduce((rest, words) => rest.replace(words, ' '), text.replace(TAKEN_BACK, ' ')).replace(HUNGRY, ' ').replace(PRAISED, '$1 ').replace(/ +/g, ' ');
  // "Swap the paneer": the food is on the cart, so the sentence is about that dish.
  const onCart = new Set((cart?.items ?? []).flatMap(({ name }) => foodsIn(tagged(plain(name)))));
  const edits = foodsIn(calm).some((food) => onCart.has(food));
  const strange = wordsOf(calm.replace(/@\w+|#[hu]/g, ' ')).some((word) => !isOrdinary(word) && !(edits && EDIT_WORDS.has(word)));
  // A sign that no one orders with, like a face that is sick.
  const signs = /[^\p{L}\p{M}\p{N}\s.,;!?।₹@#'"/&+%-]/u.test(calm.replace(/[😋🙏👍😊🙂😀😍🤤❤️🍕🍛🍲🥘🍽]/gu, ''));
  if (strange || signs || SUBJECT.test(calm)) return asked;

  // A food that stands alone beside a warning, or as the answer to a question about allergies, is no wish yet.
  const careful = warned || speaks || new RegExp(`${SPEAKS}|avoid|leave out|(?:can't|cannot|can not) (?:eat|have)|parhez|परहेज`, 'u').test(plain(last));
  const isWish = (part: string) => WISHES.test(part) || NUMBERED.test(part) || wordsOf(part.replace(/@\w+|#[hu]/g, ' ')).some((word) => DISHES.has(word));
  const alone = calm.split(/[.,;!?।]/).filter((part) => open(part).length && !isWish(part));
  return careful ? [...new Set(alone.flatMap(open))] : /^(?:lactose|gluten|dairy|casein|whey)$/.test(plain(message).replace(/[.!?]/g, '').trim()) ? asked : [];
}

const KITCHENS = new RegExp(`${START}(?:${[...new Set([...catalog.restaurants, ...catalog.dishes].map(({ name }) => plain(name)).filter((name) => /\d/.test(name)))].sort((a, b) => b.length - a.length).join('|')})${END}`, 'gu');
/** A number that counts something else than rupees: "flat 402", "100 biryanis". */
const NOT_MONEY = new RegExp(`${START}(?:flat|house|restaurant|kitchen|cafe|room|sector|block|road|street|floor|phase|plot|pin|gate|hub|no\\.?|number)(?: (?:is|no\\.?|number))? ?#?\\d+|(?<!₹ ?|rs\\.? ?)\\d+ (?=(?:people|persons?|guests?|kids|friends|plates?|portions?|pieces?|servings?|star|th|st|nd|rd|log|logon|${[...DISHES].join('|')})s?${END})`, 'gu');
/** From here on it is a telephone number or the code of a district. */
const NO_SUM = 100_000;
const TOTAL = `(?:total|in all|altogether|overall|whole order|budget|most|max(?:imum)?|sab mila ?(?:kar|ke)?|kul|कुल|मिलाकर|మొత్తం)`;

/**
 * Amounts in rupees that code gave to no limit and that stand on no page: "I have 500 with me", and those in words that it is not sure of. `prices`: what the page shows of dishes.
 * Beside a word like "total" only the total of the cart itself is known.
 */
export function unplacedSums(message: string, { max_total, whole_order }: { max_total?: number; whole_order?: boolean }, prices: number[], total?: number): number[] {
  const read = readAmounts(plain(message).replace(KITCHENS, ' '));
  const text = read.text.replace(NOT_MONEY, ' ');
  const placed = limitSums(message);
  return [...new Set([...sumsIn(text), ...read.unsure])].filter((sum) => {
    if (sum >= NO_SUM || sum === total || (whole_order && max_total !== undefined && max_total <= sum)) return false;
    const named = new RegExp(`${START}${TOTAL}${END}[^.,;!?\\d]{0,12}${sum}(?!\\d)|(?<!\\d)${sum}(?!\\d)[^.,;!?\\d]{0,12}${START}${TOTAL}${END}`, 'u').test(text);
    return !placed.includes(sum) && (named || !prices.includes(sum));
  });
}
