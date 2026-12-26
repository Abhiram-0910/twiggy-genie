import { plain } from './plain';

export const wordsOf = (text: string) => text.match(/[\p{L}\p{M}\p{N}']+/gu) ?? [];
const setOf = (lists: string[]) => new Set(lists.flatMap((words) => wordsOf(plain(words))));

/** The words with which people order. No word may stand here that can turn a food into a warning: no "not", "but", "too", "also", "over", "makes". */
export const COMMON = setOf([
  // English
  `a an the some any something anything i i'm i'd i'll i've im we we'd me us my our you your it its this that these those them he she they his her their one ones who which what how much many when where
  is are am be was there here for of to in on at with from by and or so then now if as like want wants wanted need needs would could can may will shall let let's lets have having get give bring send
  order orders ordering add put make take try find show see look looking search recommend suggest choose pick buy love loves craving crave fancy mood prefer please pls plz hi hello hey dear genie thanks thank ok okay yes sure
  today tonight tomorrow evening morning afternoon night day late early lunch dinner breakfast brunch snack snacks supper meal meals food foods dish dishes plate plates portion portions serving servings piece pieces bowl bowls
  cup glass box pack side sides starter starters main mains dessert desserts drink drinks item items thing kind type style
  spicy spicier spiciest mild milder hot cold light lighter heavy rich crispy crunchy creamy cheesy cheesier buttery garlicky sweet sour salty savoury savory tangy soft fresh healthy healthier filling warm warming tasty tastier delicious yummy good better nice great best
  cheap cheaper cheapest expensive affordable fast faster fastest quick quicker quickest quickly soon asap nearest closest near nearby rated rating top popular famous favourite favorite classic simple plain homely authentic
  restaurant restaurants place places kitchen cafe address flat floor phone call number home office house hostel work party birthday celebration guests guest friends friend family wife husband mother father mom mum dad son daughter kid kids children brother sister everyone all both people person persons per each every
  under below within less least most max maximum limit budget price prices total cost costs costing rupees rupee rs inr minutes minute min mins hour hours half
  veg vegetarian nonveg non jain vegan eggetarian pure strictly only just really very extra more double triple lot lots little bit few couple another same usual again different similar
  first second third last next arrives arrive arriving reach reaches deliver delivery delivered come comes ready hungry starving option options available possible menu cart bill receipt
  two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty thirty forty fourty fifty sixty seventy eighty ninety dozen hundred thousand`,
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
  प्लीज प्लीज़ कृपया ज़रा वही कौन कौनसा कितना कितने हज़ार हजार डेढ़ ढाई साढ़े बीस पच्चीस तीस चालीस पचास साठ सत्तर अस्सी नब्बे मिनट रुपये रुपए रूपये रु शाकाहारी वेज ऑर्डर आर्डर डिश प्लेट डाल एक्स्ट्रा`,
  // Telugu
  `నాకు మాకు నేను మేము మా నా కావాలి కావాలండి ఒక ఒకటి రెండు మూడు నాలుగు ఐదు ఆరు వంద వందల ఇవ్వు ఇవ్వండి పెట్టు పెట్టండి చేయి చెయ్యి చేయండి చెయ్యండి తెప్పించు తెప్పించండి పంపండి పంపు చూపించు చూపించండి చూపించవా ఏదైనా ఏదో కొంచెం బాగా చాలా కారం కారంగా తీపి వేడి వేడిగా చల్లగా మంచి రుచిగా స్పైసీ స్పైసీగా ఇప్పుడు ఈ ఈరోజు రోజు వెయ్యి వేల ఇరవై ముప్పై నలభై యాభై అరవై డెబ్బై ఎనభై తొంభై
  రాత్రి మధ్యాహ్నం ఉదయం సాయంత్రం లోపు లోపల కంటే తక్కువ ఎక్కువ ధరలో నిమిషాల్లో నిమిషాలు నిమిషాల రూపాయలు రూపాయల రూ తినాలి తినాలని ఉంది ఉన్న భోజనం అండి దయచేసి ప్లీజ్ మరియు లేదా ఇంకోటి ఇంకా ఆర్డర్ వెజ్ శాఖాహారం శాకాహారి ఉన్నాయా ఉందా`,
  // Words of taste and of liking (D291). None of them alone turns a warning into a wish: one other unknown word still leads to the question.
  `taste tastes flavour flavours flavor flavors smell aroma creaminess richness texture part enjoy enjoying adore bill what's swad swaad khushboo khushbu pasand पसंद स्वाद खुशबू बिल दिखा ruchi ishtam vaasana vasana రుచి ఇష్టం వాసన బిల్లు కలిపిన బాగుంటుంది బాగుంది`,
]);

/** The kitchen, in each script. The names of the data stand in CATALOG as well, in Latin letters only. */
export const KITCHEN = setOf([
  `curry gravy sauce bread naan naans roti rotis korma kofta pulao lassi kheer raita pizza burger pasta sandwich wrap cake shake icecream rice
  choice choices chutney pickle papad achar gravy stuffed tandoori tandoor kadhai karahi handi matar mutter palak gobi bhindi baingan rajma chana chickpea chickpeas lentil lentils methi malai kofte jalfrezi vindaloo tawa kulcha phulka
  chapati chapathi parotta kothu pongal vadai bonda pesarattu uttapam appam puttu avial rasam pakora pakoda bhajiya samosa kachori cutlet momo momos chowmein hakka ramen spring rolls kebab kabab kababs shawarma falafel hummus wraps burgers pizzas
  fries nuggets wings popcorn toast omelette scrambled boiled poached fried grilled roasted baked steamed smoked crisp juicy tender sizzling waffle waffles pancake pancakes pudding halwa barfi laddu ladoo jalebi rabri kulfi falooda icecream ice cream
  coffee tea chai juice smoothie shakes soda water mango banana strawberry vanilla caramel honey ginger tomato potato potatoes corn capsicum pepper lime mint coriander basil vegetable vegetables veggies veggie fruit fruits thick thin loaded homemade style`,
  `बिरयानी बिरियानी टिक्का मसाला डोसा दोसा करी चावल फ्राइड राइस नान रोटी पराठा कढ़ाई कड़ाही कोरमा पुलाव लस्सी खीर रायता सूप सलाद नूडल्स रोल पाव भाजी इडली वड़ा दाल सब्ज़ी सब्जी थाली मखनी शाही मटर पालक भुर्जी
  आलू भाजी भटूरे भेल बाउल ब्राउनी चाट चेट्टीनाड चिक्की चिली चिल्ली चॉकलेट छोले कॉम्बो कस्टर्ड दाबेली दम फ्रूट फ्राई ग्रिल्ड गुलाब जामुन हक्का हैदराबादी जीरा जोश काठी खिचड़ी लेमन मक्खनी मंचूरियन मेदु मिलेट मैसूर पानी पाओ पराठे
  पूरी रसमलाई रवा रोगन सांभर सेजवान शेजवान स्पेशल स्प्राउट्स टिक्की उपमा वडा कढ़ाही कड़ाई चटनी अचार पापड़ भरवां तंदूरी तड़का कोफ्ता गोभी भिंडी बैंगन राजमा चना मेथी कुल्चा चपाती समोसा पकौड़ा पकोड़े कचौड़ी मोमो मोमोज कबाब पिज़्ज़ा पिज्जा बर्गर सैंडविच पास्ता
  हलवा बर्फी लड्डू जलेबी कुल्फी आइसक्रीम चाय कॉफी जूस शेक केक गरमागरम करारा क्रिस्पी देसी रेस्टोरेंट ग्रेवी`,
  `బిర్యానీ దోస దోశ మసాలా కర్రీ కూర రైస్ ఫ్రైడ్ ఇడ్లీ వడ లస్సీ టిక్కా నాన్ రోటీ నూడిల్స్ సూప్
  కడాయి కఢాయి మఖనీ బటర్ ఆలూ భాజీ చాట్ చెట్టినాడ్ చిక్కీ చిల్లీ చాక్లెట్ ఛోలే కాంబో కస్టర్డ్ దబేలీ దాల్ పప్పు దమ్ ఫ్రూట్ ఫ్రై గ్రిల్డ్ గులాబ్ జామూన్ హక్కా హైదరాబాదీ జీరా జోష్ కాఠీ కిచిడీ లెమన్ మంచూరియన్ మెదు మిల్లెట్ మైసూర్ పానీ పూరీ పరాఠా
  పరోటా పావ్ రసమలై రవ్వ రోల్ రోగన్ సాంబార్ సలాడ్ షెజ్వాన్ స్పెషల్ థాలీ ఉప్మా వడలు దోసె దోసెలు ఇడ్లీలు చట్నీ పచ్చడి పచ్చళ్ళు అప్పడం తందూరీ కోఫ్తా గోబీ బెండకాయ వంకాయ రాజ్మా శనగలు చపాతీ సమోసా పకోడీ బజ్జీ మోమోస్ కబాబ్ పిజ్జా బర్గర్ శాండ్‌విచ్ పాస్తా
  హల్వా లడ్డు జిలేబీ కుల్ఫీ ఐస్‌క్రీమ్ టీ కాఫీ జ్యూస్ షేక్ కేక్ పులావ్ ఖీర్ పాయసం పెసరట్టు పొంగల్ రసం కూరగాయల అన్నం రెస్టారెంట్ గ్రేవీ`,
]);
