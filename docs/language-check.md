# Sentences to check with a native speaker

Written by `npx tsx scripts/language-check.ts` from the code, so do not edit it by hand. Correct a sentence in the file named above its table, then run the script again.

**The owner read the Hindi and Telugu sentences of version `063a081` on 27 December 2026. Nobody has read the ones that came later.** The first part of each table is about allergens, diet, money and the yes. Please read that part first: a wrong word there can cost somebody money or health.

`{total}`, `{foods}` and the like stand for values. They must stay as they are. Names of dishes and restaurants, prices and numbers stay as the data has them.

## What Genie says (src/agent/sentences.ts, src/agent/profile-words.ts, src/agent/case-words.ts, src/voice/sentences.ts)

An empty cell under English means that English takes the sentence of the server, which names the dish and the numbers. Shown with an example bill.

| Where | English | Hinglish | Hindi | Telugu |
| --- | --- | --- | --- | --- |
| food peanut | peanut | moongfali | मूँगफली | పల్లీలు |
| food tree_nut | tree nuts | kaju-badam jaise nuts | काजू-बादाम जैसे नट्स | జీడిపప్పు, బాదం వంటి నట్స్ |
| food dairy | dairy | doodh (dairy) | दूध (डेयरी) | పాలు (డెయిరీ) |
| food gluten | gluten | gluten | ग्लूटेन | గ్లూటెన్ |
| food egg | egg | anda | अंडा | గుడ్డు |
| food soy | soy | soya | सोया | సోయా |
| food shellfish | shellfish | jhinga (shellfish) | झींगा (शेलफ़िश) | రొయ్యలు (షెల్‌ఫిష్) |
| food sesame | sesame | til (sesame) | तिल | నువ్వులు |
| food mustard | mustard | sarson | सरसों | ఆవాలు |
| food fish | fish | machhli | मछली | చేపలు |
| question: a food | Should I leave out everything with peanut? [Yes, leave it out] [No, it’s fine] | Kya main moongfali wali har cheez chhod doon? [Haan, chhod do] [Nahi, chalega] | क्या मैं मूँगफली वाली हर चीज़ छोड़ दूँ? [हाँ, छोड़ दो] [नहीं, चलेगा] | పల్లీలు ఉన్నవన్నీ వదిలేయనా? [అవును, వదిలేయండి] [లేదు, పర్వాలేదు] |
| question: a food without a label | The data does not label sesame, so I can only write it on the bill and not check a dish for it. | Data mein til (sesame) ka label nahi hai, isliye main ise sirf bill par likh sakta hoon, kisi dish mein check nahi kar sakta. | डेटा में तिल का लेबल नहीं है, इसलिए मैं इसे सिर्फ़ बिल पर लिख सकता हूँ, किसी डिश में जाँच नहीं सकता। | డేటాలో నువ్వులు గురించి లేబుల్ లేదు, కాబట్టి దాన్ని బిల్లుపై రాయగలను అంతే, ఏ వంటకంలోనూ తనిఖీ చేయలేను. |
| question: an amount | Is ₹500 the most for the whole order? [Yes, the most] [No, it isn’t] | Kya poore order ke liye ₹500 hi sabse zyada hai? [Haan, isse zyada nahi] [Nahi, aisa nahi hai] | क्या पूरे ऑर्डर के लिए ₹500 ही सबसे ज़्यादा है? [हाँ, इससे ज़्यादा नहीं] [नहीं, ऐसा नहीं है] | మొత్తం ఆర్డర్‌కు ₹500 మించకూడదా? [అవును, మించకూడదు] [లేదు, అలా కాదు] |
| question: both | Should I leave out everything with dairy, and is ₹500 the most for the whole order? [Yes to both] [Only leave out dairy] [Only at most ₹500] [No to both] | Kya main doodh (dairy) wali har cheez chhod doon, aur kya poore order ke liye ₹500 hi sabse zyada hai? [Dono haan] [Sirf doodh (dairy) chhod do] [Sirf ₹500 tak] [Dono nahi] | क्या मैं दूध (डेयरी) वाली हर चीज़ छोड़ दूँ, और क्या पूरे ऑर्डर के लिए ₹500 ही सबसे ज़्यादा है? [दोनों हाँ] [सिर्फ़ दूध (डेयरी) छोड़ दो] [सिर्फ़ ₹500 तक] [दोनों नहीं] | పాలు (డెయిరీ) ఉన్నవన్నీ వదిలేయనా, మొత్తం ఆర్డర్ ₹500 మించకూడదా? [రెండూ అవును] [పాలు (డెయిరీ) మాత్రమే వదిలేయండి] [₹500 లోపు మాత్రమే] [రెండూ కాదు] |
| question: no label | The data does not label mustard, so I cannot check any dish for it. Shall I go on anyway? [Go on] [Stop] | Data mein mustard ka label nahi hai, isliye main koi dish iske liye check nahi kar sakta. Phir bhi aage badhoon? [Aage badho] [Ruko] | डेटा में mustard का लेबल नहीं है, इसलिए मैं किसी डिश को इसके लिए जाँच नहीं सकता। फिर भी आगे बढ़ूँ? [आगे बढ़ो] [रुको] | డేటాలో mustard గురించి లేబుల్ లేదు, కాబట్టి ఏ వంటకాన్నీ దాని కోసం తనిఖీ చేయలేను. అయినా కొనసాగించనా? [కొనసాగించు] [ఆపు] |
| closing question | Shall I place the order for 2 Masala Dosa, ₹240? | Kya main 2 Masala Dosa ka order kar doon, ₹240? | क्या मैं 2 Masala Dosa का ऑर्डर कर दूँ, ₹240? | 2 Masala Dosa ఆర్డర్ చేయనా, ₹240? |
| second yes | Nothing is ordered yet. The total is above ₹2,000. Order it anyway? [Yes] [No] | Abhi kuch order nahi hua. Total ₹2400 hai, jo aapke budget ya ₹2,000 se zyada hai. Phir bhi order karoon? [Haan] [Nahi] | अभी कुछ ऑर्डर नहीं हुआ। कुल ₹2400 है, जो आपके बजट या ₹2,000 से ज़्यादा है। फिर भी ऑर्डर करूँ? [हाँ] [नहीं] | ఇంకా ఏమీ ఆర్డర్ కాలేదు. మొత్తం ₹2400, ఇది మీ బడ్జెట్ లేదా ₹2,000 కంటే ఎక్కువ. అయినా ఆర్డర్ చేయనా? [అవును] [వద్దు] |
| bill, read aloud | 2 Masala Dosa from Curry Leaf, there in about 25 minutes. The total is ₹240. Shall I place the order? | Curry Leaf se 2 Masala Dosa, lagbhag 25 minute mein. Total ₹240 hai. Kya main order kar doon? | Curry Leaf से 2 Masala Dosa, लगभग 25 मिनट में। कुल ₹240 है। क्या मैं ऑर्डर कर दूँ? | Curry Leaf నుండి 2 Masala Dosa, సుమారు 25 నిమిషాల్లో. మొత్తం ₹240. ఆర్డర్ చేయనా? |
| asked once more | Let me ask once more, to be sure. | Pakka karne ke liye ek baar phir poochta hoon. | पक्का करने के लिए एक बार फिर पूछता हूँ। | ఖాయం చేసుకోవడానికి మరోసారి అడుగుతున్నాను. |
| asked once more, the question | Shall I place the order for 2 Masala Dosa, ₹240? | Kya main 2 Masala Dosa ka order kar doon, ₹240? | क्या मैं 2 Masala Dosa का ऑर्डर कर दूँ, ₹240? | 2 Masala Dosa ఆర్డర్ చేయనా, ₹240? |
| the words that order | To go on, say “place the order”. | Aage badhne ke liye “order kar do” boliye. | आगे बढ़ने के लिए “ऑर्डर कर दो” बोलिए। | కొనసాగించడానికి “ఆర్డర్ చేయండి” అని చెప్పండి. |
| the bill was read wrong | I did not read the bill to you correctly, so I order nothing by voice. Please check the bill and tap the yes button. | Maine bill aapko sahi se padhkar nahi sunaya, isliye awaaz se kuch order nahi karta. Bill dekhkar yes button tap kijiye. | मैंने बिल आपको सही से पढ़कर नहीं सुनाया, इसलिए आवाज़ से कुछ ऑर्डर नहीं करता। बिल देखकर बटन दबाइए। | బిల్లు మీకు సరిగ్గా చదివి వినిపించలేదు, కాబట్టి మాటతో ఏమీ ఆర్డర్ చేయను. బిల్లు చూసి బటన్ నొక్కండి. |
| profile: saved | Saved in your profile. Budget: ₹500 instead of ₹300. | Aapki profile mein save ho gaya. Budget: ₹300 ki jagah ₹500. | आपकी प्रोफ़ाइल में सेव हो गया। बजट: ₹300 की जगह ₹500। | మీ ప్రొఫైల్‌లో సేవ్ చేశాను. బడ్జెట్: ₹300 బదులు ₹500. |
| profile: may I save | Shall I save this in your profile? Foods to avoid: none instead of peanut. [Yes] [No] | Kya main yeh aapki profile mein save karoon? Jo nahi khana: moongfali ki jagah kuch nahi. [Haan] [Nahi] | क्या मैं यह आपकी प्रोफ़ाइल में सेव करूँ? जो नहीं खाना: मूँगफली की जगह कुछ नहीं। [हाँ] [नहीं] | ఇది మీ ప్రొఫైల్‌లో సేవ్ చేయనా? తినకూడనివి: పల్లీలు బదులు ఏమీ లేదు. [అవును] [వద్దు] |
| profile: a diet that allows more | Shall I save this in your profile? Diet: non-vegetarian instead of Jain. | Kya main yeh aapki profile mein save karoon? Diet: Jain ki jagah nonveg. | क्या मैं यह आपकी प्रोफ़ाइल में सेव करूँ? आहार: जैन की जगह मांसाहारी। | ఇది మీ ప్రొఫైల్‌లో సేవ్ చేయనా? ఆహారం: జైన్ బదులు మాంసాహారం. |
| profile: the other diets | Diet: vegetarian instead of eggetarian. | Diet: veg aur anda ki jagah veg. | आहार: शाकाहारी और अंडा की जगह शाकाहारी। | ఆహారం: శాకాహారం, గుడ్డు బదులు శాకాహారం. |
| profile: the old address, aloud | Address: Flat 1 instead of the old one. | Address: purane ki jagah Flat 1. | पता: पुराने की जगह Flat 1। | చిరునామా: పాతదానికి బదులు Flat 1. |
| profile: not changed | Your profile stays as it was. | Aapki profile waisi hi hai. | आपकी प्रोफ़ाइल वैसी ही है। | మీ ప్రొఫైల్ మారలేదు. |
| profile: the same | Your profile says that already. | Aapki profile mein yahi likha hai. | आपकी प्रोफ़ाइल में यही लिखा है। | మీ ప్రొఫైల్‌లో ఇప్పటికే అలాగే ఉంది. |
| profile: a value is missing | What shall I save in your profile? City: | Profile mein kya save karoon? City: | प्रोफ़ाइल में क्या सेव करूँ? शहर: | ప్రొఫైల్‌లో ఏమి సేవ్ చేయాలి? నగరం: |
| profile: which city | I deliver in six cities only: Bengaluru, Mumbai, Delhi, Hyderabad, Chennai, Pune. Which one shall I save? | Main sirf chhe shehron mein deliver karta hoon: Bengaluru, Mumbai, Delhi, Hyderabad, Chennai, Pune. Kaunsa save karoon? | मैं सिर्फ़ छह शहरों में डिलीवर करता हूँ: Bengaluru, Mumbai, Delhi, Hyderabad, Chennai, Pune। कौन सा सेव करूँ? | నేను ఆరు నగరాల్లో మాత్రమే డెలివరీ చేస్తాను: Bengaluru, Mumbai, Delhi, Hyderabad, Chennai, Pune. ఏది సేవ్ చేయాలి? |
| profile: arrival time | Arrival times are measured to the middle of Bengaluru until you set your place on the Profile page. | Pahunchne ka time Bengaluru ke beech tak naapa jaata hai, jab tak aap Profile page par apni jagah nahi batate. | पहुँचने का समय Bengaluru के बीच तक नापा जाता है, जब तक आप प्रोफ़ाइल पेज पर अपनी जगह नहीं बताते। | మీరు ప్రొఫైల్ పేజీలో మీ స్థలం చెప్పే వరకు, చేరే సమయం Bengaluru మధ్య వరకు లెక్కిస్తాను. |
| profile: the bill is over | The bill from before no longer counts. Ask for a new one when you want to order. | Pehle wala bill ab nahi chalega. Order karna ho to naya bill maangiye. | पहले वाला बिल अब नहीं चलेगा। ऑर्डर करना हो तो नया बिल माँगिए। | ముందు బిల్లు ఇక చెల్లదు. ఆర్డర్ చేయాలంటే కొత్త బిల్లు అడగండి. |
| profile: empty the cart? | Your cart is from Bengaluru and cannot be delivered in Mumbai. Shall I empty the cart? | Aapka cart Bengaluru ka hai aur Mumbai mein deliver nahi ho sakta. Kya main cart khaali kar doon? | आपका कार्ट Bengaluru का है और Mumbai में डिलीवर नहीं हो सकता। क्या मैं कार्ट ख़ाली कर दूँ? | మీ కార్ట్ Bengaluruది, Mumbaiలో డెలివరీ కాదు. కార్ట్ ఖాళీ చేయనా? |
| profile: emptied | Your cart is empty now. | Aapka cart ab khaali hai. | आपका कार्ट अब ख़ाली है। | మీ కార్ట్ ఇప్పుడు ఖాళీగా ఉంది. |
| profile: cart kept | The cart stays. You can order it when your city is Bengaluru again. | Cart waisa hi hai. City phir se Bengaluru hone par aap ise order kar sakte hain. | कार्ट वैसा ही है। शहर फिर से Bengaluru होने पर आप इसे ऑर्डर कर सकते हैं। | కార్ట్ అలాగే ఉంది. మీ నగరం మళ్లీ Bengaluru అయినప్పుడు ఆర్డర్ చేయవచ్చు. |
| profile: the cart changed and fits the new city | Your cart has changed and can be delivered in Pune, so it stays. | Aapka cart badal gaya hai aur Pune mein deliver ho sakta hai, isliye use rehne diya. | आपका कार्ट बदल गया है और Pune में डिलीवर हो सकता है, इसलिए उसे रहने दिया। | మీ కార్ట్ మారింది, Puneలో డెలివరీ అవుతుంది, కాబట్టి అలాగే ఉంచాను. |
| profile: the language in the same question | Language of the answers: हिन्दी. | Jawab ki bhasha: हिन्दी. | जवाब की भाषा: हिन्दी। | సమాధానాల భాష: हिन्दी. |
| also heard | I also heard no peanut and veg only and at most ₹300 and at most 30 minutes, and I keep to that. | Maine yeh bhi suna: moongfali nahi aur sirf veg aur ₹300 tak aur 30 minute ke andar. Main iska dhyan rakhunga. | मैंने यह भी सुना: मूँगफली नहीं और सिर्फ़ veg और ₹300 तक और 30 मिनट के अंदर। मैं इसका ध्यान रखूँगा। | ఇది కూడా విన్నాను: పల్లీలు వద్దు, veg మాత్రమే, ₹300 లోపు, 30 నిమిషాల లోపు. దాన్ని పాటిస్తాను. |
| spoken yes | I heard a yes, but nobody read the bill to you, so nothing is ordered yet. Look at the bill and tap the yes button, or say it in full. | Maine aapki haan suni, par bill aapko padhkar nahi sunaya gaya, isliye abhi kuch order nahi hua. Bill dekhkar yes button tap kijiye, ya poora boliye. | मैंने आपकी हाँ सुनी, पर बिल आपको पढ़कर नहीं सुनाया गया, इसलिए अभी कुछ ऑर्डर नहीं हुआ। बिल देखकर बटन दबाइए, या पूरा बोलिए। | మీ అవును విన్నాను, కానీ బిల్లు మీకు చదివి వినిపించలేదు, కాబట్టి ఇంకా ఏమీ ఆర్డర్ కాలేదు. బిల్లు చూసి బటన్ నొక్కండి, లేదా పూర్తిగా చెప్పండి. |
| placed | Your order is placed. You can follow it here, and cancel it until the kitchen starts. | Aapka order ho gaya. Aap ise yahin track kar sakte hain, aur kitchen shuru hone tak cancel bhi kar sakte hain. | आपका ऑर्डर हो गया। आप इसे यहीं देख सकते हैं, और रसोई शुरू होने तक रद्द भी कर सकते हैं। | మీ ఆర్డర్ అయింది. దీన్ని ఇక్కడే చూడవచ్చు, వంట మొదలయ్యే వరకు రద్దు కూడా చేయవచ్చు. |
| look_again | Nothing is ordered yet. Please look at the total once more. | Abhi kuch order nahi hua. Total ek baar phir dekh lijiye. | अभी कुछ ऑर्डर नहीं हुआ। कुल रकम एक बार फिर देख लीजिए। | ఇంకా ఏమీ ఆర్డర్ కాలేదు. మొత్తం ధర మరోసారి చూడండి. |
| new_receipt | Here is the new receipt. | Yeh nayi receipt hai. | यह नई रसीद है। | ఇది కొత్త రసీదు. |
| here | Here is your receipt. | Yeh aapki receipt hai. | यह आपकी रसीद है। | ఇది మీ రసీదు. |
| order_unknown | The connection was cut off while I placed the order, so I cannot say if it went through. Check your orders before you try again. | Order karte waqt connection kat gaya, isliye main nahi bata sakta ki order hua ya nahi. Dobara try karne se pehle apne orders dekh lijiye. | ऑर्डर करते समय कनेक्शन कट गया, इसलिए मैं नहीं बता सकता कि ऑर्डर हुआ या नहीं। दोबारा कोशिश करने से पहले अपने ऑर्डर देख लीजिए। | ఆర్డర్ చేస్తుండగా కనెక్షన్ తెగిపోయింది, కాబట్టి ఆర్డర్ అయిందో లేదో చెప్పలేను. మళ్లీ ప్రయత్నించే ముందు మీ ఆర్డర్లు చూడండి. |
| cut_off | My answer was cut off here. | Mera jawab yahin kat gaya. | मेरा जवाब यहीं कट गया। | నా జవాబు ఇక్కడే ఆగిపోయింది. |
| cut_off_nothing | My answer was cut off here, and nothing was ordered with it. | Mera jawab yahin kat gaya, aur isse kuch order nahi hua. | मेरा जवाब यहीं कट गया, और इससे कुछ ऑर्डर नहीं हुआ। | నా జవాబు ఇక్కడే ఆగిపోయింది, దీనితో ఏమీ ఆర్డర్ కాలేదు. |
| language_set | From now on I answer in English, and the page is in English. | Ab se main Hinglish mein jawab dunga. Page English mein rahega. | अब से मैं हिंदी में जवाब दूँगा, और पेज भी हिंदी में है। | ఇక నుంచి తెలుగులో సమాధానం ఇస్తాను, పేజీ కూడా తెలుగులో ఉంటుంది. |
| as_spoken | From now on I answer in the language you use. | Ab se main usi bhasha mein jawab dunga jo aap bolenge. | अब से मैं उसी भाषा में जवाब दूँगा जो आप बोलेंगे। | ఇక నుంచి మీరు మాట్లాడే భాషలోనే సమాధానం ఇస్తాను. |
| food_question | What do you feel like eating? | Aaj kya khane ka mann hai? | आज क्या खाने का मन है? | ఈ రోజు ఏం తినాలని ఉంది? |
| item_question | Which dish do you want to change? | Kaunsi dish badalni hai? | आप कौन सी डिश बदलना चाहते हैं? | మీరు ఏ వంటకాన్ని మార్చాలనుకుంటున్నారు? |
| restaurant_question | Which restaurant did you mean? | Aapka matlab kaunsa restaurant tha? | आपका मतलब किस रेस्टोरेंट से था? | మీరు ఏ రెస్టారెంట్ గురించి అడిగారు? |
| restaurant_missing | I couldn’t find “Curry Leaf” in your city. | Aapke shehar mein “Curry Leaf” nahi mila. | आपके शहर में “Curry Leaf” नहीं मिला। | మీ నగరంలో “Curry Leaf” కనిపించలేదు. |
| no answer | I could not get an answer. Please look at your cart and your orders before you ask again. | Mujhe jawab nahi mila. Dobara poochne se pehle apna cart aur orders dekh lijiye. | मुझे जवाब नहीं मिला। दोबारा पूछने से पहले अपना कार्ट और ऑर्डर देख लीजिए। | నాకు జవాబు రాలేదు. మళ్లీ అడిగే ముందు మీ కార్ట్, ఆర్డర్లు చూడండి. |
| no answer, but the order is there | The answer got lost, but your order went through. It is not ordered twice. | Jawab raste mein kho gaya, par aapka order ho gaya hai. Yeh do baar order nahi hua. | जवाब रास्ते में खो गया, पर आपका ऑर्डर हो गया है। यह दो बार ऑर्डर नहीं हुआ। | జవాబు దారిలో పోయింది, కానీ మీ ఆర్డర్ అయింది. ఇది రెండుసార్లు ఆర్డర్ కాలేదు. |
| which order to cancel | Which order should I cancel? [Dosa Co 25, ₹272] [Chaat Hub 1, ₹343] [Cancel none] | Kaunsa order cancel karoon? [Dosa Co 25, ₹272] [Chaat Hub 1, ₹343] [Koi cancel mat karo] | कौन सा ऑर्डर रद्द करूँ? [Dosa Co 25, ₹272] [Chaat Hub 1, ₹343] [कोई रद्द मत करो] | ఏ ఆర్డర్‌ను రద్దు చేయాలి? [Dosa Co 25, ₹272] [Chaat Hub 1, ₹343] [ఏదీ రద్దు చేయకు] |
| cancelled | That order is cancelled. | Woh order cancel ho gaya. | वह ऑर्डर रद्द हो गया। | ఆ ఆర్డర్ రద్దు అయింది. |
| request: for which dish | Which dish is that for: No onion? [Masala Dosa] [Rava Upma] [All of them] | Yeh kis dish ke liye hai: No onion? [Masala Dosa] [Rava Upma] [Sab ke liye] | यह किस डिश के लिए है: No onion? [Masala Dosa] [Rava Upma] [सभी के लिए] | ఇది ఏ వంటకం కోసం: No onion? [Masala Dosa] [Rava Upma] [అన్నిటికీ] |
| request: written down | Noted for the kitchen: No onion, Less oil. It answers after you order and before it cooks. | Kitchen ke liye likh diya: No onion, Less oil. Order ke baad aur pakaane se pehle kitchen jawab degi. | रसोई के लिए लिख दिया: No onion, Less oil। ऑर्डर के बाद और पकाने से पहले रसोई जवाब देगी। | వంటగది కోసం రాశాను: No onion, Less oil. ఆర్డర్ తర్వాత, వండే ముందు వంటగది జవాబు ఇస్తుంది. |
| request: the kitchen says no | The kitchen can't leave out the masala in Masala Dosa. Cook it as it is, or cancel? [Cook it as it is] [Cancel the order] | Kitchen yeh nahi kar sakti: No masala (Masala Dosa). Waise hi banayein ya cancel karein? [Waise hi banao] [Order cancel karo] | रसोई यह नहीं कर सकती: No masala (Masala Dosa)। वैसे ही बनाएँ या रद्द करें? [वैसे ही बनाओ] [ऑर्डर रद्द करो] | వంటగది ఇది చేయలేదు: No masala (Masala Dosa). అలాగే వండమంటారా, రద్దు చేయాలా? [అలాగే వండండి] [ఆర్డర్ రద్దు చేయండి] |
| request: cook it anyway | All right, the kitchen cooks it as it is. | Theek hai, kitchen ise waise hi banayegi. | ठीक है, रसोई इसे वैसे ही बनाएगी। | సరే, వంటగది దాన్ని అలాగే వండుతుంది. |
| request: two orders wait | More than one order waits for your answer. Please tap the button at the one you mean. | Ek se zyada order aapke jawab ka intezaar kar rahe hain. Jis order ki baat hai, uska button dabaiye. | एक से ज़्यादा ऑर्डर आपके जवाब का इंतज़ार कर रहे हैं। जिस ऑर्डर की बात है, उसका बटन दबाइए। | ఒకటి కంటే ఎక్కువ ఆర్డర్లు మీ జవాబు కోసం ఎదురుచూస్తున్నాయి. మీరు చెప్పే ఆర్డర్ దగ్గర ఉన్న బటన్ నొక్కండి. |
| cheaper dish: which one | Which one shall I swap for the cheaper dish of the same name? [The cheaper Masala Dosa] [The cheaper Rava Upma] | Kaunsi dish ki jagah usi naam ki sasti dish loon? [Masala Dosa sasta wala] [Rava Upma sasta wala] | किस डिश की जगह उसी नाम की सस्ती डिश लूँ? [Masala Dosa सस्ता वाला] [Rava Upma सस्ता वाला] | ఏ వంటకానికి బదులు అదే పేరున్న చవకైనది తీసుకోను? [Masala Dosa చవకైనది] [Rava Upma చవకైనది] |
| cheaper dish: swapped | Swapped: Masala Dosa for ₹212 in place of ₹272. | Badal diya: Masala Dosa, ₹272 ki jagah ₹212 mein. | बदल दिया: Masala Dosa, ₹272 की जगह ₹212 में। | మార్చాను: Masala Dosa, ₹272 బదులు ₹212. |
| report: somebody is unwell | If you feel unwell or have a reaction, call 112 or a doctor first. | Agar tabiyat kharab hai ya reaction ho raha hai, to pehle 112 ya doctor ko call karein. | अगर तबीयत खराब है या रिएक्शन हो रहा है, तो पहले 112 या डॉक्टर को कॉल करें। | మీకు ఒంట్లో బాగోలేకపోతే లేదా రియాక్షన్ వస్తే, ముందు 112కి లేదా డాక్టర్‌కి కాల్ చేయండి. |
| report: missing | Masala Dosa, missing, order of 1:20 pm. Right? [Yes, report it] [No] | Masala Dosa, nahi aaya, 1:20 pm ka order. Sahi hai? [Haan, report karo] [Nahi] | Masala Dosa, नहीं आया, 1:20 pm का ऑर्डर। सही है? [हाँ, रिपोर्ट करो] [नहीं] | Masala Dosa, రాలేదు, 1:20 pm ఆర్డర్. సరేనా? [అవును, రిపోర్ట్ చేయి] [వద్దు] |
| report: wrong_dish | Masala Dosa, another dish came, order of 1:20 pm. Right? [Yes, report it] [No] | Masala Dosa, doosri dish aayi, 1:20 pm ka order. Sahi hai? [Haan, report karo] [Nahi] | Masala Dosa, दूसरी डिश आई, 1:20 pm का ऑर्डर। सही है? [हाँ, रिपोर्ट करो] [नहीं] | Masala Dosa, వేరే వంటకం వచ్చింది, 1:20 pm ఆర్డర్. సరేనా? [అవును, రిపోర్ట్ చేయి] [వద్దు] |
| report: request_not_followed | Masala Dosa, request not followed, order of 1:20 pm. Right? [Yes, report it] [No] | Masala Dosa, request nahi maani gayi, 1:20 pm ka order. Sahi hai? [Haan, report karo] [Nahi] | Masala Dosa, रिक्वेस्ट नहीं मानी गई, 1:20 pm का ऑर्डर। सही है? [हाँ, रिपोर्ट करो] [नहीं] | Masala Dosa, అడిగినట్టు చేయలేదు, 1:20 pm ఆర్డర్. సరేనా? [అవును, రిపోర్ట్ చేయి] [వద్దు] |
| report: against_my_rules | Masala Dosa, against your food rules, order of 1:20 pm. Right? [Yes, report it] [No] | Masala Dosa, aapke khane ke niyam ke khilaaf, 1:20 pm ka order. Sahi hai? [Haan, report karo] [Nahi] | Masala Dosa, आपके खाने के नियमों के ख़िलाफ़, 1:20 pm का ऑर्डर। सही है? [हाँ, रिपोर्ट करो] [नहीं] | Masala Dosa, మీ ఆహార నియమాలకు విరుద్ధం, 1:20 pm ఆర్డర్. సరేనా? [అవును, రిపోర్ట్ చేయి] [వద్దు] |
| report: late | Masala Dosa, too late, order of 1:20 pm. Right? [Yes, report it] [No] | Masala Dosa, bahut der se aaya, 1:20 pm ka order. Sahi hai? [Haan, report karo] [Nahi] | Masala Dosa, बहुत देर से आया, 1:20 pm का ऑर्डर। सही है? [हाँ, रिपोर्ट करो] [नहीं] | Masala Dosa, చాలా ఆలస్యంగా వచ్చింది, 1:20 pm ఆర్డర్. సరేనా? [అవును, రిపోర్ట్ చేయి] [వద్దు] |
| report: other | Masala Dosa, something else was wrong, order of 1:20 pm. Right? [Yes, report it] [No] | Masala Dosa, kuch aur galat tha, 1:20 pm ka order. Sahi hai? [Haan, report karo] [Nahi] | Masala Dosa, कुछ और गलत था, 1:20 pm का ऑर्डर। सही है? [हाँ, रिपोर्ट करो] [नहीं] | Masala Dosa, ఇంకేదో తప్పు జరిగింది, 1:20 pm ఆర్డర్. సరేనా? [అవును, రిపోర్ట్ చేయి] [వద్దు] |
| report: the whole order | The whole order | Poora order | पूरा ऑर्डर | మొత్తం ఆర్డర్ |
| report: which dish | Which dish do you mean? | Aap kis dish ki baat kar rahe hain? | आप किस डिश की बात कर रहे हैं? | మీరు ఏ వంటకం గురించి చెబుతున్నారు? |
| report: which order | Which order do you mean? | Aap kis order ki baat kar rahe hain? | आप किस ऑर्डर की बात कर रहे हैं? | మీరు ఏ ఆర్డర్ గురించి చెబుతున్నారు? |
| report: which request | Which request was not followed? | Kaunsi request nahi maani gayi? | कौन सी रिक्वेस्ट नहीं मानी गई? | మీరు అడిగిన దేన్ని చేయలేదు? |
| report: not made | All right, I reported nothing. | Theek hai, maine kuch report nahi kiya. | ठीक है, मैंने कुछ रिपोर्ट नहीं किया। | సరే, నేను ఏమీ రిపోర్ట్ చేయలేదు. |
| report: behind the decision | If you see it differently, say "I disagree", and it goes to a person. | Agar aap sahmat nahi hain, to "main sahmat nahi hoon" kahiye, phir yeh ek insaan ke paas jaata hai. | अगर आप सहमत नहीं हैं, तो "मैं सहमत नहीं" कहिए, फिर यह एक इंसान के पास जाता है। | మీరు ఒప్పుకోకపోతే "నేను ఒప్పుకోను" అనండి, అప్పుడు అది ఒక మనిషి దగ్గరకు వెళ్తుంది. |
| none cancelled | Nothing was cancelled. | Kuch cancel nahi hua. | कुछ भी रद्द नहीं हुआ। | ఏదీ రద్దు కాలేదు. |
| new limit | The limit for this order is ₹600 now. Your profile still says ₹300, so above that I ask you a second time. | Is order ki limit ab ₹600 hai. Aapki profile mein ab bhi ₹300 hai, isliye usse upar main dobara poochunga. | इस ऑर्डर की सीमा अब ₹600 है। आपकी प्रोफ़ाइल में अब भी ₹300 है, इसलिए उससे ऊपर मैं दोबारा पूछूँगा। | ఈ ఆర్డర్ పరిమితి ఇప్పుడు ₹600. మీ ప్రొఫైల్‌లో ఇంకా ₹300 ఉంది, కాబట్టి దాని పైన మళ్లీ అడుగుతాను. |
| refused CART_CHANGED | The cart, a price or the profile changed after the last receipt, so nothing was ordered. | Receipt ke baad cart, price ya profile badal gaya, isliye order nahi hua. | रसीद के बाद कार्ट, दाम या प्रोफ़ाइल बदल गई, इसलिए ऑर्डर नहीं हुआ। | రసీదు తర్వాత కార్ట్, ధర లేదా ప్రొఫైల్ మారింది, కాబట్టి ఆర్డర్ కాలేదు. |
| refused CANNOT_CANCEL | That order can no longer be cancelled. | Woh order ab cancel nahi ho sakta. | वह ऑर्डर अब रद्द नहीं हो सकता। | ఆ ఆర్డర్‌ను ఇక రద్దు చేయలేరు. |
| error DAILY_LIMIT | You have used your 60 messages for today. Search, cart and order still work by hand. | Aaj ke 60 messages poore ho gaye. Search, cart aur order haath se ab bhi chalte hain. | आज के 60 संदेश पूरे हो गए। खोज, कार्ट और ऑर्डर हाथ से अब भी चलते हैं। | ఈ రోజు 60 సందేశాలు అయిపోయాయి. వెతకడం, కార్ట్, ఆర్డర్ చేతితో ఇప్పటికీ పనిచేస్తాయి. |
| error CHAT_BUSY | Genie is still working on your last message. Please wait a moment. | Genie abhi aapke pichhle message par kaam kar raha hai. Thoda rukiye. | Genie अभी आपके पिछले संदेश पर काम कर रहा है। थोड़ा रुकिए। | Genie ఇంకా మీ ముందు సందేశంపై పనిచేస్తోంది. కొంచెం ఆగండి. |
| error RECEIPT_OUTDATED | That receipt is no longer the newest one, so nothing was ordered. Look at the last receipt, or ask for a new one. | Yeh receipt ab sabse nayi nahi hai, isliye kuch order nahi hua. Aakhri receipt dekhiye, ya nayi maangiye. | यह रसीद अब सबसे नई नहीं है, इसलिए कुछ ऑर्डर नहीं हुआ। आखिरी रसीद देखिए, या नई माँगिए। | ఈ రసీదు ఇప్పుడు కొత్తది కాదు, కాబట్టి ఏమీ ఆర్డర్ కాలేదు. చివరి రసీదు చూడండి, లేదా కొత్తది అడగండి. |
| error MODEL_UNAVAILABLE | Genie cannot answer right now. Search, cart and order still work by hand. | Genie abhi jawab nahi de pa raha. Search, cart aur order haath se ab bhi chalte hain. | Genie अभी जवाब नहीं दे पा रहा। खोज, कार्ट और ऑर्डर हाथ से अब भी चलते हैं। | Genie ఇప్పుడు జవాబు ఇవ్వలేకపోతోంది. వెతకడం, కార్ట్, ఆర్డర్ చేతితో ఇప్పటికీ పనిచేస్తాయి. |
| error TIME_LIMIT | That took too long, so Genie stopped. Your cart may have changed. Please try again. | Isme bahut time lag gaya, isliye Genie ruk gaya. Cart badla ho sakta hai. Phir se try kijiye. | इसमें बहुत समय लग गया, इसलिए Genie रुक गया। कार्ट बदला हो सकता है। फिर से कोशिश कीजिए। | చాలా సమయం పట్టింది, కాబట్టి Genie ఆగింది. కార్ట్ మారి ఉండవచ్చు. మళ్లీ ప్రయత్నించండి. |
| error STEP_LIMIT | Genie did not finish within its steps. Your cart may have changed. Please try again. | Genie apne steps mein kaam poora nahi kar paya. Cart badla ho sakta hai. Phir se try kijiye. | Genie अपने चरणों में काम पूरा नहीं कर पाया। कार्ट बदला हो सकता है। फिर से कोशिश कीजिए। | Genie తన దశల్లో పని పూర్తి చేయలేదు. కార్ట్ మారి ఉండవచ్చు. మళ్లీ ప్రయత్నించండి. |
| error TEMPORARY_ERROR | Something went wrong on our side. Please try again. | Hamari taraf kuch gadbad ho gayi. Phir se try kijiye. | हमारी तरफ़ कुछ गड़बड़ हो गई। फिर से कोशिश कीजिए। | మా వైపు ఏదో పొరపాటు జరిగింది. మళ్లీ ప్రయత్నించండి. |
| refused CART_EMPTY |  | Aapka cart khaali hai, isliye bill nahi ban sakta. | आपका कार्ट ख़ाली है, इसलिए बिल नहीं बन सकता। | మీ కార్ట్ ఖాళీగా ఉంది, కాబట్టి బిల్లు తయారు కాదు. |
| refused ALLERGEN_CONFLICT |  | Cart mein aisi dish hai jisme woh cheez hai jo aap nahi kha sakte, isliye order nahi hua. | कार्ट में ऐसी डिश है जिसमें वह चीज़ है जो आप नहीं खा सकते, इसलिए ऑर्डर नहीं हुआ। | కార్ట్‌లో మీరు తినకూడనిది ఉన్న వంటకం ఉంది, కాబట్టి ఆర్డర్ కాలేదు. |
| refused DIET_CONFLICT |  | Cart mein aisi dish hai jo aapki diet mein nahi aati, isliye order nahi hua. | कार्ट में ऐसी डिश है जो आपके खान-पान के नियम में नहीं आती, इसलिए ऑर्डर नहीं हुआ। | కార్ట్‌లో మీ ఆహార నియమానికి సరిపోని వంటకం ఉంది, కాబట్టి ఆర్డర్ కాలేదు. |
| refused OVER_LIMIT |  | Yeh aapki bataayi hui price limit se zyada hai, isliye order nahi hua. | यह आपकी बताई हुई कीमत की सीमा से ज़्यादा है, इसलिए ऑर्डर नहीं हुआ। | ఇది మీరు చెప్పిన ధర పరిమితి కంటే ఎక్కువ, కాబట్టి ఆర్డర్ కాలేదు. |
| refused TOO_SLOW |  | Yeh aapke bataaye hue time mein nahi pahunchega, isliye order nahi hua. | यह आपके बताए हुए समय में नहीं पहुँचेगा, इसलिए ऑर्डर नहीं हुआ। | ఇది మీరు చెప్పిన సమయంలోపు రాదు, కాబట్టి ఆర్డర్ కాలేదు. |
| refused RESTAURANT_CLOSED |  | Yeh restaurant abhi band hai aur order nahi leta. | यह रेस्टोरेंट अभी बंद है और ऑर्डर नहीं लेता। | ఈ రెస్టారెంట్ ఇప్పుడు మూసి ఉంది, ఆర్డర్లు తీసుకోదు. |
| refused OUT_OF_AREA |  | Yeh restaurant aapke shehar mein nahi hai. | यह रेस्टोरेंट आपके शहर में नहीं है। | ఈ రెస్టారెంట్ మీ నగరంలో లేదు. |
| refused CONFIRMATION_EXPIRED |  | Receipt ka time khatam ho gaya, isliye order nahi hua. | रसीद का समय खत्म हो गया, इसलिए ऑर्डर नहीं हुआ। | రసీదు సమయం అయిపోయింది, కాబట్టి ఆర్డర్ కాలేదు. |

## The mail for a new password (src/server/reset-mail.ts)

| Where | English | Hinglish | Hindi | Telugu |
| --- | --- | --- | --- | --- |
| subject | Set a new password for Twiggy Genie | Twiggy Genie ka naya password set kijiye | Twiggy Genie का नया पासवर्ड बनाइए | Twiggy Genie కొత్త పాస్‌వర్డ్ పెట్టుకోండి |
| asked | Somebody asked for a new password for your account at Twiggy Genie. This link lets you set one: | Kisi ne Twiggy Genie par aapke account ke liye naya password maanga hai. Is link se aap naya password set kar sakte hain: | किसी ने Twiggy Genie पर आपके खाते के लिए नया पासवर्ड माँगा है। इस लिंक से आप नया पासवर्ड बना सकते हैं: | Twiggy Genieలో మీ ఖాతాకు కొత్త పాస్‌వర్డ్ కావాలని ఎవరో అడిగారు. ఈ లింక్‌తో కొత్త పాస్‌వర్డ్ పెట్టుకోవచ్చు: |
| button | Set a new password | Naya password set karo | नया पासवर्ड बनाइए | కొత్త పాస్‌వర్డ్ పెట్టు |
| rules | The link works once, for 30 minutes. With the new password you are logged out everywhere, and all your keys for other assistants end. | Yeh link ek hi baar chalega, 30 minute tak. Naye password ke baad aap har jagah se log out ho jaoge, aur doosre assistants ki saari keys band ho jayengi. | यह लिंक एक ही बार चलेगा, 30 मिनट तक। नए पासवर्ड के बाद आप हर जगह से लॉग आउट हो जाएँगे, और दूसरे असिस्टेंट की सारी कुंजियाँ बंद हो जाएँगी। | ఈ లింక్ ఒక్కసారే, 30 నిమిషాల వరకే పనిచేస్తుంది. కొత్త పాస్‌వర్డ్ పెట్టాక మీరు అన్ని చోట్లా లాగ్ అవుట్ అవుతారు, ఇతర అసిస్టెంట్ల కీలన్నీ ఆగిపోతాయి. |
| not_you | Was it not you? Then ignore this mail. Nothing has changed. | Aapne nahi maanga? Toh is mail ko ignore kijiye. Kuch nahi badla hai. | आपने नहीं माँगा? तो इस मेल को छोड़ दीजिए। कुछ नहीं बदला है। | అడిగింది మీరు కాదా? అయితే ఈ మెయిల్‌ను వదిలేయండి. ఏమీ మారలేదు. |

## The page (src/components/words/hi.ts, src/components/words/te.ts)

Hinglish has no page of its own: who chooses it hears and reads Genie in Hinglish, and the page stays English.

| English | Hindi | Telugu |
| --- | --- | --- |
| Veg | वेज | వెజ్ |
| Jain | जैन | జైన్ |
| Veg and egg | वेज और अंडा | వెజ్, గుడ్డు |
| Any diet | सब कुछ | అన్నీ తింటాను |
| With egg | अंडे वाला | గుడ్డు ఉంది |
| Non-veg | नॉन-वेज | నాన్ వెజ్ |
| Peanut | मूँगफली | పల్లీలు |
| Tree nut | काजू-बादाम जैसे नट्स | జీడిపప్పు, బాదం వంటి నట్స్ |
| Dairy | दूध (डेयरी) | పాలు (డెయిరీ) |
| Gluten | ग्लूटेन | గ్లూటెన్ |
| Egg | अंडा | గుడ్డు |
| Soy | सोया | సోయా |
| Shellfish | झींगा (शेलफ़िश) | రొయ్యలు (షెల్‌ఫిష్) |
| Diet | खान-पान | ఆహార నియమం |
| Allergens | एलर्जी वाली चीज़ें | అలర్జీ పదార్థాలు |
| Avoid | परहेज़ | వద్దన్నవి |
| Nothing to avoid | कोई परहेज़ नहीं | వద్దన్నవి ఏమీ లేవు |
| No {foods} | {foods} नहीं | {foods} వద్దు |
| Never put these in my cart | ये चीज़ें मेरे कार्ट में कभी न डालें | ఇవి నా కార్ట్‌లో ఎప్పుడూ వేయవద్దు |
| in {count} | {count} में | {count} వంటకాల్లో |
| Anything else you avoid | और कुछ जो आप नहीं खाते | మీరు తినని ఇంకేమైనా |
| The data has no label for other foods, so I can only warn you about them. | बाकी चीज़ों का डेटा में लेबल नहीं है, इसलिए मैं उनके बारे में सिर्फ़ चेतावनी दे सकता हूँ। | మిగతా పదార్థాలకు డేటాలో లేబుల్ లేదు, కాబట్టి వాటి గురించి హెచ్చరించడం మాత్రమే చేయగలను. |
| Fits a veg diet | वेज के हिसाब से ठीक | వెజ్ నియమానికి సరిపోతుంది |
| Fits a Jain diet | जैन खान-पान के हिसाब से ठीक | జైన్ నియమానికి సరిపోతుంది |
| Fits a veg and egg diet | वेज और अंडे के हिसाब से ठीक | వెజ్, గుడ్డు నియమానికి సరిపోతుంది |
| No diet to keep to | खान-पान की कोई शर्त नहीं | ఆహార నియమం ఏదీ లేదు |
| Fits each person’s diet | हर व्यक्ति के खान-पान के हिसाब से ठीक | ప్రతి ఒక్కరి ఆహార నియమానికి సరిపోతుంది |
| Does not fit the diet | खान-पान के हिसाब से ठीक नहीं | ఆహార నియమానికి సరిపోదు |
| No dish lists {foods} | किसी डिश के लेबल में {foods} नहीं है | ఏ వంటకం లేబుల్‌లోనూ {foods} ఉన్నట్టు లేదు |
| No dish lists what its eater avoids | किसी डिश के लेबल में वह चीज़ नहीं है जो उसे खाने वाला नहीं खाता | ఏ వంటకం లేబుల్‌లోనూ దాన్ని తినే వ్యక్తి వద్దన్నది లేదు |
| You named no allergen that the data labels | आपने ऐसी कोई चीज़ नहीं बताई जिसका डेटा में लेबल है | డేటాలో లేబుల్ ఉన్న అలర్జీ పదార్థం ఏదీ మీరు చెప్పలేదు |
| A dish lists something that must be avoided | एक डिश के लेबल में ऐसी चीज़ है जो नहीं खानी है | ఒక వంటకం లేబుల్‌లో తినకూడనిది ఉంది |
| no {foods} listed | लेबल में {foods} नहीं | లేబుల్‌లో {foods} ఉన్నట్టు లేదు |
| none named | कुछ नहीं बताया | ఏదీ చెప్పలేదు |
| no avoided food listed | परहेज़ की चीज़ लेबल में नहीं | వద్దన్నవి లేబుల్‌లో లేవు |
| {foods}: not labelled | {foods}: लेबल नहीं है | {foods}: లేబుల్ లేదు |
| {foods} and {more} more: not labelled | {foods} और {more} और: लेबल नहीं है | {foods}, ఇంకా {more}: లేబుల్ లేదు |
| . Ask the restaurant before you order. | । ऑर्डर से पहले रेस्टोरेंट से पूछ लीजिए। | . ఆర్డర్ చేసే ముందు రెస్టారెంట్‌ను అడగండి. |
| {food}: not labelled. The data does not say which dishes contain it. Ask the restaurant before you order. | {food}: लेबल नहीं है। डेटा यह नहीं बताता कि यह किन डिश में है। ऑर्डर से पहले रेस्टोरेंट से पूछ लीजिए। | {food}: లేబుల్ లేదు. ఇది ఏ వంటకాల్లో ఉందో డేటా చెప్పదు. ఆర్డర్ చేసే ముందు రెస్టారెంట్‌ను అడగండి. |
| {foods}: this kitchen also cooks with it. The data says nothing about traces. | {foods}: इस रसोई में यह भी इस्तेमाल होता है। थोड़ा-सा अंश आ सकता है या नहीं, यह डेटा नहीं बताता। | {foods}: ఈ వంటగదిలో ఇది కూడా వాడతారు. కొద్దిగా కలిసే అవకాశం గురించి డేటా ఏమీ చెప్పదు. |
| Total, dishes only | कुल, सिर्फ़ डिश का | మొత్తం, వంటకాలకు మాత్రమే |
| Total | कुल | మొత్తం |
| You can cancel at no cost until the kitchen starts to cook, about {seconds} seconds after your yes. | जब तक रसोई पकाना शुरू नहीं करती, आप बिना किसी खर्च के रद्द कर सकते हैं: आपकी हाँ के बाद करीब {seconds} सेकंड तक। | వంటగది వండటం మొదలుపెట్టే వరకు ఖర్చు లేకుండా రద్దు చేయవచ్చు: మీరు అవును అన్న తర్వాత సుమారు {seconds} సెకన్లు. |
| {name}: the same dish is also listed here for {price}, {less} less. | {name}: यही डिश यहाँ {price} में भी है, {less} कम। | {name}: ఇదే వంటకం ఇక్కడ {price}కి కూడా ఉంది, {less} తక్కువ. |
| {name}: the same dish is also listed here for {price}, {less} less for each. | {name}: यही डिश यहाँ {price} में भी है, हर एक पर {less} कम। | {name}: ఇదే వంటకం ఇక్కడ {price}కి కూడా ఉంది, ఒక్కొక్కదానికి {less} తక్కువ. |
| It differs: {differences}. | फ़र्क: {differences}। | తేడా: {differences}. |
| spice {now} instead of {before} | तीखापन {before} की जगह {now} | కారం {before} బదులు {now} |
| lists {food} | {food} है | {food} ఉంది |
| does not list {food} | {food} नहीं लिखा है | {food} రాయలేదు |
| First of {count} that fit: {reason}. | सही बैठने वाली {count} डिश में सबसे पहले: {reason}। | సరిపోయే {count} వంటకాల్లో మొదటిది: {reason}. |
| First of {count} with the same {things}: {reason}. | एक जैसी {things} वाली {count} डिश में सबसे पहले: {reason}। | ఒకే {things} ఉన్న {count} వంటకాల్లో మొదటిది: {reason}. |
| Behind the one before: {reason}. | पिछली डिश के बाद: {reason}। | ముందున్న దాని తర్వాత: {reason}. |
| The only one that fits. | सिर्फ़ यही सही बैठती है। | సరిపోయేది ఇదొక్కటే. |
| The name says {food}, the menu has none. | नाम में {food} है, मेन्यू में नहीं। | పేరులో {food} ఉంది, మెనూలో లేదు. |
| it has the highest dish rating | इसकी रेटिंग सबसे ऊँची है | దీని రేటింగ్ అన్నిటికంటే ఎక్కువ |
| it arrives soonest | यह सबसे जल्दी पहुँचती है | ఇది అన్నిటికంటే త్వరగా వస్తుంది |
| it costs least | इसका दाम सबसे कम है | దీని ధర అన్నిటికంటే తక్కువ |
| its dish ID is the lowest | इसका डिश नंबर सबसे छोटा है | దీని వంటకం నంబర్ అన్నిటికంటే చిన్నది |
| its dish rating is lower | इसकी रेटिंग कम है | దీని రేటింగ్ తక్కువ |
| it arrives later | यह देर से पहुँचती है | ఇది ఆలస్యంగా వస్తుంది |
| it costs more | इसका दाम ज़्यादा है | దీని ధర ఎక్కువ |
| its dish ID is higher | इसका डिश नंबर बड़ा है | దీని వంటకం నంబర్ పెద్దది |
| dish rating | रेटिंग | రేటింగ్ |
| arrival time | पहुँचने का समय | వచ్చే సమయం |
| price | कीमत | ధర |
| The data has no delivery fee, tax or discount. The total is the sum of the dishes. | डेटा में डिलीवरी का खर्च, टैक्स या छूट नहीं है। कुल रकम सिर्फ़ डिश के दामों का जोड़ है। | డేటాలో డెలివరీ రుసుము, పన్ను, తగ్గింపు లేవు. మొత్తం అంటే వంటకాల ధరల కూడిక మాత్రమే. |
| {price} each | एक का {price} | ఒక్కటి {price} |
| {quantity} at {price} | {quantity}, एक का {price} | {quantity}, ఒక్కటి {price} |
| Price | दाम | ధర |
| Up to {price} | {price} तक | {price} వరకు |
| Up to {price} a dish | एक डिश {price} तक | ఒక్కో వంటకం {price} వరకు |
| Ask me again above {price} | {price} से ऊपर दोबारा पूछो | {price} దాటితే మళ్లీ అడుగు |
| {total}, within your {limit} | {total}, आपकी {limit} की सीमा के अंदर | {total}, మీ {limit} పరిమితి లోపే |
| {total} of your {limit} | {limit} में से {total} | {limit}లో {total} |
| {total} for all dishes | सब डिश के {total} | అన్ని వంటకాలకు {total} |
| {total}, over | {total}, ज़्यादा | {total}, ఎక్కువ |
| {total} is over your limit | {total} आपकी सीमा से ज़्यादा है | {total} మీ పరిమితి కంటే ఎక్కువ |
| {total} is over your {limit} budget | {total} आपके {limit} के बजट से ज़्यादा है | {total} మీ {limit} బడ్జెట్ కంటే ఎక్కువ |
| {total} is above {limit}, so I ask twice | {total}, {limit} से ज़्यादा है, इसलिए मैं दो बार पूछता हूँ | {total}, {limit} కంటే ఎక్కువ, కాబట్టి రెండుసార్లు అడుగుతాను |
| Yes, order for {total} | हाँ, {total} में ऑर्डर करो | అవును, {total}కి ఆర్డర్ చేయి |
| {passed} of {total} checks passed | {total} में से {passed} जाँच सही | {total}లో {passed} తనిఖీలు సరిపోయాయి |
| All five checks passed | पाँचों जाँच सही हैं | ఐదు తనిఖీలు సరిపోయాయి |
| New bill: {total} | नया बिल: {total} | కొత్త బిల్లు: {total} |
| Checking the new bill | नया बिल जाँच रहा हूँ | కొత్త బిల్లు తనిఖీ చేస్తున్నాను |
| Nothing is ordered yet. | अभी कुछ ऑर्डर नहीं हुआ। | ఇంకా ఏమీ ఆర్డర్ కాలేదు. |
| Order it anyway? | फिर भी ऑर्डर करूँ? | అయినా ఆర్డర్ చేయనా? |
| Order anyway | फिर भी ऑर्डर करो | అయినా ఆర్డర్ చేయి |
| Change it | बदलना है | మార్చాలి |
| Your order is placed. | आपका ऑर्डर हो गया। | మీ ఆర్డర్ అయింది. |
| Nothing is ordered yet. Please look at the total once more. | अभी कुछ ऑर्डर नहीं हुआ। कुल रकम एक बार फिर देख लीजिए। | ఇంకా ఏమీ ఆర్డర్ కాలేదు. మొత్తం ధర మరోసారి చూడండి. |
| Here is the bill. Look at it, then say yes. | यह रहा बिल। देख लीजिए, फिर हाँ कहिए। | ఇదిగో బిల్లు. చూసి, తర్వాత అవును అనండి. |
| That answer did not reach its end. Check your cart and your orders before you send it again. | वह जवाब पूरा नहीं पहुँचा। दोबारा भेजने से पहले अपना कार्ट और ऑर्डर देख लीजिए। | ఆ జవాబు పూర్తిగా రాలేదు. మళ్లీ పంపే ముందు మీ కార్ట్, ఆర్డర్లు చూడండి. |
| Look at it, then say yes. | देख लीजिए, फिर हाँ कहिए। | చూసి, తర్వాత అవును అనండి. |
| The bill: {count} dish, {total} in all. | बिल: {count} डिश, कुल {total}। | బిల్లు: {count} వంటకం, మొత్తం {total}. |
| The bill: {count} dishes, {total} in all. | बिल: {count} डिश, कुल {total}। | బిల్లు: {count} వంటకాలు, మొత్తం {total}. |
| Done. One order is placed, {total}. | हो गया। एक ऑर्डर कर दिया, {total}। | అయింది. ఒక ఆర్డర్ చేశాను, {total}. |
| There is no new bill: {why} | नया बिल नहीं बना: {why} | కొత్త బిల్లు రాలేదు: {why} |
| Say it your way. You see the bill first, and nothing is ordered until you say yes. | अपने शब्दों में कहिए। पहले बिल दिखेगा, और आपकी हाँ के बिना कुछ ऑर्डर नहीं होगा। | మీ మాటల్లో చెప్పండి. ముందు బిల్లు చూస్తారు, మీరు అవును అనే వరకు ఏమీ ఆర్డర్ కాదు. |
| An order is placed only after your own yes. Your rules, your cart and your orders are kept on the server. | ऑर्डर सिर्फ़ आपकी अपनी हाँ के बाद होता है। आपके नियम, कार्ट और ऑर्डर सर्वर पर रखे हैं। | మీరు స్వయంగా అవును అన్నాకే ఆర్డర్ అవుతుంది. మీ నియమాలు, కార్ట్, ఆర్డర్లు సర్వర్‌లో ఉన్నాయి. |
| Nothing was ordered by this | इससे कुछ ऑर्डर नहीं हुआ | దీనితో ఏమీ ఆర్డర్ కాలేదు |
| Your sentence can add rules. It can never loosen them. | आपका वाक्य नियम जोड़ सकता है, उन्हें कभी ढीला नहीं कर सकता। | మీ వాక్యం నియమాలను చేర్చగలదు, ఎప్పుడూ సడలించలేదు. |
| Ask me again above, in rupees | इतने रुपये से ऊपर दोबारा पूछो | ఇన్ని రూపాయలు దాటితే మళ్లీ అడుగు |
| One yes is enough below this. Above {price} I always ask twice. | इससे कम पर एक हाँ काफ़ी है। {price} से ऊपर मैं हमेशा दो बार पूछता हूँ। | దీని కంటే తక్కువైతే ఒక్క అవును చాలు. {price} దాటితే ఎప్పుడూ రెండుసార్లు అడుగుతాను. |
| The amount must be a whole number of rupees. | रकम पूरे रुपयों में होनी चाहिए। | మొత్తం పూర్తి రూపాయల్లో ఉండాలి. |
| Your order from before, with the prices and rules of today. | आपका पिछला ऑर्डर, आज के दाम और नियमों के साथ। | మీ పాత ఆర్డర్, ఈ రోజు ధరలు, నియమాలతో. |
| Cancel order | ऑर्डर रद्द करो | ఆర్డర్ రద్దు చేయి |
| Yes, cancel it | हाँ, रद्द करो | అవును, రద్దు చేయి |
| Keep it | रहने दो | అలాగే ఉంచు |
| Take it anyway | फिर भी ले लो | అయినా తీసుకో |
| Your login has ended. Log in again, your rules and orders are still there. | आपका लॉगिन खत्म हो गया। फिर से लॉग इन कीजिए, आपके नियम और ऑर्डर वहीं हैं। | మీ లాగిన్ ముగిసింది. మళ్లీ లాగిన్ అవ్వండి, మీ నియమాలు, ఆర్డర్లు అలాగే ఉన్నాయి. |
| Choose your city and what you eat first, then I can check every dish. | पहले अपना शहर और खान-पान चुनिए, फिर मैं हर डिश जाँच सकता हूँ। | ముందు మీ నగరం, మీరు తినేవి ఎంచుకోండి, అప్పుడు ప్రతి వంటకాన్నీ తనిఖీ చేయగలను. |
| There is nothing in the cart yet. Pick a dish first. | कार्ट में अभी कुछ नहीं है। पहले एक डिश चुनिए। | కార్ట్‌లో ఇంకా ఏమీ లేదు. ముందు ఒక వంటకం ఎంచుకోండి. |
| That bill was too old, so nothing was ordered. | वह बिल पुराना हो गया था, इसलिए कुछ ऑर्डर नहीं हुआ। | ఆ బిల్లు పాతదైపోయింది, కాబట్టి ఏమీ ఆర్డర్ కాలేదు. |
| That bill no longer counts, so nothing was ordered. | वह बिल अब मान्य नहीं है, इसलिए कुछ ऑर्डर नहीं हुआ। | ఆ బిల్లు ఇక చెల్లదు, కాబట్టి ఏమీ ఆర్డర్ కాలేదు. |
| That bill was already used. Nothing was ordered a second time. | वह बिल पहले ही इस्तेमाल हो चुका है। दूसरी बार कुछ ऑर्डर नहीं हुआ। | ఆ బిల్లు ఇప్పటికే వాడారు. రెండోసారి ఏమీ ఆర్డర్ కాలేదు. |
| The cart, a price or your rules changed after that bill, so nothing was ordered. | उस बिल के बाद कार्ट, दाम या आपके नियम बदल गए, इसलिए कुछ ऑर्डर नहीं हुआ। | ఆ బిల్లు తర్వాత కార్ట్, ధర లేదా మీ నియమాలు మారాయి, కాబట్టి ఏమీ ఆర్డర్ కాలేదు. |
| That does not fit the diet that holds for this order. | यह इस ऑर्डर के खान-पान के नियम में नहीं आता। | ఇది ఈ ఆర్డర్‌కు ఉన్న ఆహార నియమానికి సరిపోదు. |
| That lists something you avoid. | इसके लेबल में ऐसी चीज़ है जो आप नहीं खाते। | దీని లేబుల్‌లో మీరు వద్దన్నది ఉంది. |
| That kitchen is closed right now. | वह रसोई अभी बंद है। | ఆ వంటగది ఇప్పుడు మూసి ఉంది. |
| That kitchen is not in your city. | वह रसोई आपके शहर में नहीं है। | ఆ వంటగది మీ నగరంలో లేదు. |
| Your cart holds dishes from another kitchen. | आपके कार्ट में दूसरी रसोई की डिश हैं। | మీ కార్ట్‌లో వేరే వంటగది వంటకాలు ఉన్నాయి. |
| That is more than the limit you named. | यह आपकी बताई सीमा से ज़्यादा है। | ఇది మీరు చెప్పిన పరిమితి కంటే ఎక్కువ. |
| That would arrive later than you said. | यह आपके बताए समय से देर में पहुँचेगा। | ఇది మీరు చెప్పిన సమయం కంటే ఆలస్యంగా వస్తుంది. |
| I could not find that. | यह नहीं मिला। | అది కనిపించలేదు. |
| That is not a value I can take. | यह मान नहीं लिया जा सकता। | ఈ విలువ తీసుకోలేను. |
| That were many tries. Wait a minute, then try again. | बहुत बार कोशिश हुई। एक मिनट रुककर फिर कोशिश कीजिए। | చాలాసార్లు ప్రయత్నించారు. ఒక నిమిషం ఆగి మళ్లీ ప్రయత్నించండి. |
| The kitchen has started, so the order can no longer be cancelled. | रसोई ने शुरू कर दिया है, इसलिए ऑर्डर अब रद्द नहीं हो सकता। | వంట మొదలైంది, కాబట్టి ఆర్డర్‌ను ఇక రద్దు చేయలేరు. |
| Please say yes once more to this total. | इस कुल रकम के लिए एक बार और हाँ कहिए। | ఈ మొత్తానికి మరోసారి అవును చెప్పండి. |
| Something went wrong on our side. Please try again. | हमारी तरफ़ कुछ गड़बड़ हुई। फिर से कोशिश कीजिए। | మా వైపు ఏదో పొరపాటు జరిగింది. మళ్లీ ప్రయత్నించండి. |
| That took too long. Please try again. | बहुत देर लग गई। फिर से कोशिश कीजिए। | చాలా సమయం పట్టింది. మళ్లీ ప్రయత్నించండి. |
| That took too long, so I cannot say if it was done. Look first, then try again. | बहुत देर लग गई, इसलिए मैं नहीं कह सकता कि काम हुआ या नहीं। पहले देखिए, फिर कोशिश कीजिए। | చాలా సమయం పట్టింది, కాబట్టి అది జరిగిందో లేదో చెప్పలేను. ముందు చూసి, తర్వాత ప్రయత్నించండి. |
| Could not reach the server. Check your connection, then try again. | सर्वर तक नहीं पहुँच पाया। अपना कनेक्शन देखिए, फिर कोशिश कीजिए। | సర్వర్‌ను చేరుకోలేకపోయాను. మీ కనెక్షన్ చూసి, మళ్లీ ప్రయత్నించండి. |
| Could not reach the server. Check your connection and look if it was done, then try again. | सर्वर तक नहीं पहुँच पाया। अपना कनेक्शन देखिए और यह भी कि काम हुआ या नहीं, फिर कोशिश कीजिए। | సర్వర్‌ను చేరుకోలేకపోయాను. మీ కనెక్షన్, పని జరిగిందో లేదో చూసి, మళ్లీ ప్రయత్నించండి. |
| The connection was cut off while I placed the order, so I cannot say if it went through. Check your orders before you try again. | ऑर्डर करते समय कनेक्शन कट गया, इसलिए मैं नहीं कह सकता कि ऑर्डर हुआ या नहीं। दोबारा कोशिश से पहले अपने ऑर्डर देख लीजिए। | ఆర్డర్ చేస్తుండగా కనెక్షన్ తెగిపోయింది, కాబట్టి ఆర్డర్ అయిందో లేదో చెప్పలేను. మళ్లీ ప్రయత్నించే ముందు మీ ఆర్డర్లు చూడండి. |
| What do you want to eat? | आज क्या खाना है? | ఏం తింటారు? |
| Follow it | देखिए कहाँ है | ఎక్కడుందో చూడండి |
| There in about {minutes} min | लगभग {minutes} मिनट में | సుమారు {minutes} నిమిషాల్లో |
| , measured to the middle of the city | , शहर के बीच तक नापकर | , నగరం మధ్య వరకు లెక్కించి |
| In your cart, not checked yet | आपके कार्ट में, अभी जाँचा नहीं | మీ కార్ట్‌లో ఉంది, ఇంకా తనిఖీ కాలేదు |
| Show the bill | बिल दिखाओ | బిల్లు చూపించు |
| {check}: checking | {check}: जाँच रहा हूँ | {check}: తనిఖీ చేస్తున్నాను |
| Kitchen | रसोई | వంటగది |
| Arrival | पहुँचने का समय | చేరే సమయం |
| open now | अभी खुली है | ఇప్పుడు తెరిచి ఉంది |
| The kitchen takes orders now | रसोई अभी ऑर्डर ले रही है | వంటగది ఇప్పుడు ఆర్డర్లు తీసుకుంటోంది |
| The kitchen is closed | रसोई बंद है | వంటగది మూసి ఉంది |
| About {minutes} minutes | लगभग {minutes} मिनट | సుమారు {minutes} నిమిషాలు |
| About {minutes} minutes, within your {limit} | लगभग {minutes} मिनट, आपके {limit} मिनट के अंदर | సుమారు {minutes} నిమిషాలు, మీ {limit} నిమిషాల లోపే |
| {minutes} of your {limit} min | {limit} में से {minutes} मिनट | {limit}లో {minutes} నిమి. |
| about {minutes} min | लगभग {minutes} मिनट | సుమారు {minutes} నిమి. |
| It arrives later than your limit | यह आपके समय से देर में पहुँचेगा | ఇది మీ సమయం దాటి వస్తుంది |
| Your address has no map point, so the arrival time is measured to the middle of the city. | आपके पते की नक्शे पर जगह नहीं है, इसलिए समय शहर के बीच तक का है। | మీ చిరునామాకు మ్యాప్‌లో స్థానం లేదు, కాబట్టి సమయం నగరం మధ్య వరకు లెక్కించాను. |
| I cannot reach the server. | मैं सर्वर तक नहीं पहुँच पा रहा। | సర్వర్‌ను చేరుకోలేకపోతున్నాను. |
| I cannot reach the server | मैं सर्वर तक नहीं पहुँच पा रहा | సర్వర్‌ను చేరుకోలేకపోతున్నాను |
| Try again | फिर से कोशिश करो | మళ్లీ ప్రయత్నించు |
| Looking up cities | शहर देख रहा हूँ | నగరాలు చూస్తున్నాను |
| Still looking up cities, one moment. | अभी शहर देख रहा हूँ, एक पल। | ఇంకా నగరాలు చూస్తున్నాను, ఒక్క క్షణం. |
| Your city | आपका शहर | మీ నగరం |
| {count} open kitchen | {count} खुली रसोई | {count} తెరిచిన వంటగది |
| {count} open kitchens | {count} खुली रसोइयाँ | {count} తెరిచిన వంటగదులు |
| Add to your sentence | अपने वाक्य में जोड़िए | మీ వాక్యానికి చేర్చండి |
| {count} dish fits | {count} डिश ठीक है | {count} వంటకం సరిపోతుంది |
| {count} dishes fit | {count} डिश ठीक हैं | {count} వంటకాలు సరిపోతాయి |
| Spicy | तीखा | కారంగా |
| Mild | कम तीखा | కారం తక్కువ |
| Under {price} | {price} से कम | {price} లోపు |
| In {minutes} min | {minutes} मिनट में | {minutes} నిమిషాల్లో |
| {minutes} min | {minutes} मिनट | {minutes} నిమి. |
| {minutes} min to cook | पकने में {minutes} मिनट | వండడానికి {minutes} నిమి. |
| {dish} is on the bill, add one more | {dish} बिल पर है, एक और जोड़िए | {dish} బిల్లులో ఉంది, ఇంకోటి చేర్చండి |
| Put {dish} on the bill | {dish} बिल में डालिए | {dish} బిల్లులో వేయండి |
| {count} piece | {count} | {count} |
| {count} pieces | {count} | {count} |
| You | आप | మీరు |
| How many {dish} | कितने {dish} | ఎన్ని {dish} |
| Remove {dish} | {dish} हटाइए | {dish} తీసేయండి |
| One less {dish} | {dish} एक कम | {dish} ఒకటి తగ్గించండి |
| One more {dish} | {dish} एक और | {dish} ఇంకొకటి |
| Nothing in {city} fits every rule | {city} में कुछ भी हर नियम पर ठीक नहीं बैठता | {city}లో అన్ని నియమాలకూ సరిపోయేది ఏదీ లేదు |
| The last dishes went with “{rule}”. | आखिरी डिश “{rule}” पर छूट गईं। | చివరి వంటకాలు “{rule}” దగ్గర పోయాయి. |
| The closest safe dish is {dish} from {place}, {price}, {minutes} min. | आपके परहेज़ के हिसाब से सबसे पास की डिश {place} की {dish} है, {price}, {minutes} मिनट। | మీ ఆహార నియమాలకు సరిపోయే దగ్గరి వంటకం {place} నుంచి {dish}, {price}, {minutes} నిమిషాలు. |
| It breaks one of your other wishes. | पर यह आपकी एक और शर्त पूरी नहीं करती। | కానీ ఇది మీ మరో కోరికకు సరిపోదు. |
| Your login has ended | आपका लॉगिन खत्म हो गया | మీ లాగిన్ ముగిసింది |
| Guests stay for a limited time. Choose your city again and go on. | मेहमान कुछ ही समय के लिए रहते हैं। अपना शहर फिर चुनिए और आगे बढ़िए। | అతిథులు కొంత సమయమే ఉంటారు. మీ నగరం మళ్లీ ఎంచుకుని కొనసాగండి. |
| Your rules and orders are still there. | आपके नियम और ऑर्डर वहीं हैं। | మీ నియమాలు, ఆర్డర్లు అలాగే ఉన్నాయి. |
| Start again | फिर से शुरू करो | మళ్లీ మొదలుపెట్టు |
| Log in | लॉग इन | లాగిన్ |
| Sign up | साइन अप | సైన్ అప్ |
| One kitchen for each order | एक ऑर्डर में एक ही रसोई | ఒక ఆర్డర్‌కు ఒకే వంటగది |
| Your cart holds dishes from {place}. {dish} comes from a different one. | आपके कार्ट में {place} की डिश हैं। {dish} दूसरी रसोई से है। | మీ కార్ట్‌లో {place} వంటకాలు ఉన్నాయి. {dish} వేరే వంటగది నుంచి వస్తుంది. |
| another kitchen | दूसरी रसोई | వేరే వంటగది |
| Replace the cart | कार्ट बदल दो | కార్ట్ మార్చేయి |
| Not possible | नहीं हो सकता | కుదరదు |
| To the group | ग्रुप पर जाओ | గ్రూప్‌కు వెళ్లు |
| All right | ठीक है | సరే |
| Your cart and your orders are safe there. | आपका कार्ट और ऑर्डर वहाँ सुरक्षित हैं। | మీ కార్ట్, ఆర్డర్లు అక్కడ భద్రంగా ఉన్నాయి. |
| Not sent twice | दो बार नहीं भेजा | రెండుసార్లు పంపలేదు |
| I had already done something when the answer broke off, so your message was not sent again. Look at the bill and your orders, then go on. | जवाब बीच में कटने तक मैं कुछ कर चुका था, इसलिए आपका संदेश दोबारा नहीं भेजा। बिल और अपने ऑर्डर देखिए, फिर आगे बढ़िए। | జవాబు ఆగిపోయే ముందే నేను కొంత పని చేశాను, కాబట్టి మీ సందేశం మళ్లీ పంపలేదు. బిల్లు, మీ ఆర్డర్లు చూసి కొనసాగండి. |
| That did not work | यह नहीं हुआ | అది కుదరలేదు |
| The connection broke | कनेक्शन कट गया | కనెక్షన్ తెగిపోయింది |
| The answer was cut off. I look what the server has done before I send anything again. | जवाब बीच में कट गया। कुछ भी दोबारा भेजने से पहले मैं देखता हूँ कि सर्वर ने क्या किया है। | జవాబు మధ్యలో ఆగిపోయింది. మళ్లీ ఏదైనా పంపే ముందు సర్వర్ ఏం చేసిందో చూస్తాను. |
| I cannot think right now | मैं अभी सोच नहीं पा रहा | ఇప్పుడు ఆలోచించలేకపోతున్నాను |
| That was a lot for one day | एक दिन के लिए बहुत हो गया | ఒక రోజుకు చాలా అయింది |
| I had to stop | मुझे रुकना पड़ा | ఆగాల్సి వచ్చింది |
| Pick by hand | हाथ से चुनो | మీరే ఎంచుకోండి |
| That bill is too old | वह बिल पुराना हो गया | ఆ బిల్లు పాతదైపోయింది |
| The cart has changed | कार्ट बदल गया है | కార్ట్ మారింది |
| Prices and kitchens can change, so a bill counts only for a short time. Get a new one, nothing is ordered yet. | दाम और रसोइयाँ बदल सकती हैं, इसलिए बिल थोड़े समय ही चलता है। नया बिल लीजिए, अभी कुछ ऑर्डर नहीं हुआ। | ధరలు, వంటగదులు మారవచ్చు, కాబట్టి బిల్లు కొద్దిసేపే చెల్లుతుంది. కొత్తది తీసుకోండి, ఇంకా ఏమీ ఆర్డర్ కాలేదు. |
| The bill no longer shows what is in the cart. Get a new one, nothing is ordered yet. | बिल अब वह नहीं दिखाता जो कार्ट में है। नया बिल लीजिए, अभी कुछ ऑर्डर नहीं हुआ। | కార్ట్‌లో ఉన్నది బిల్లు ఇక చూపించడం లేదు. కొత్తది తీసుకోండి, ఇంకా ఏమీ ఆర్డర్ కాలేదు. |
| Your rules | आपके नियम | మీ నియమాలు |
| City | शहर | నగరం |
| Not chosen yet | अभी नहीं चुना | ఇంకా ఎంచుకోలేదు |
| Within {minutes} minutes | {minutes} मिनट के अंदर | {minutes} నిమిషాల లోపు |
| Any time | कभी भी | ఎప్పుడైనా |
| of {dishes} dishes fit right now | {dishes} में से, अभी ठीक | {dishes}లో, ఇప్పుడు సరిపోతాయి |
| My usual: {dish}, {price} | मेरा हमेशा वाला: {dish}, {price} | నేను ఎప్పుడూ తీసుకునేది: {dish}, {price} |
| Same as last time: {dish}, {price} | पिछली बार वाला: {dish}, {price} | పోయినసారి తీసుకున్నదే: {dish}, {price} |
| Where are you? | आप कहाँ हैं? | మీరు ఎక్కడ ఉన్నారు? |
| One tap is enough to start. You can sign up later. | शुरू करने के लिए एक टैप काफ़ी है। साइन अप बाद में कर सकते हैं। | మొదలుపెట్టడానికి ఒక్కసారి నొక్కితే చాలు. సైన్ అప్ తర్వాత చేయవచ్చు. |
| dishes in {city} | {city} में डिश | {city}లో వంటకాలు |
| dishes in your city | आपके शहर में डिश | మీ నగరంలో వంటకాలు |
| fit all your rules | आपके सब नियमों पर ठीक | మీ అన్ని నియమాలకూ సరిపోతాయి |
| left after: {rule} | इसके बाद बचीं: {rule} | దీని తర్వాత మిగిలినవి: {rule} |
| Open now | अभी खुली | ఇప్పుడు తెరిచినవి |
| Veg or egg | वेज या अंडा | వెజ్ లేదా గుడ్డు |
| No allergy named | कोई एलर्जी नहीं बताई | అలర్జీ ఏదీ చెప్పలేదు |
| Veg only | सिर्फ़ वेज | వెజ్ మాత్రమే |
| Spice {min}+ | तीखापन {min}+ | కారం {min}+ |
| Spice {min} to {max} | तीखापन {min} से {max} | కారం {min} నుంచి {max} |
| Rated {stars}+ | रेटिंग {stars}+ | రేటింగ్ {stars}+ |
| Still working on this, one moment. | अभी इसी पर काम कर रहा हूँ, एक पल। | ఇంకా దీని మీదే పని చేస్తున్నాను, ఒక్క క్షణం. |
| Reading your sentence | आपका वाक्य पढ़ रहा हूँ | మీ వాక్యం చదువుతున్నాను |
| Looking for dishes | डिश ढूँढ रहा हूँ | వంటకాలు వెతుకుతున్నాను |
| Reading a menu | मेन्यू पढ़ रहा हूँ | మెనూ చదువుతున్నాను |
| Putting a dish in the cart | कार्ट में डिश डाल रहा हूँ | కార్ట్‌లో వంటకం వేస్తున్నాను |
| Changing the cart | कार्ट बदल रहा हूँ | కార్ట్ మారుస్తున్నాను |
| Looking at the cart | कार्ट देख रहा हूँ | కార్ట్ చూస్తున్నాను |
| Checking the cart for a bill | बिल के लिए कार्ट जाँच रहा हूँ | బిల్లు కోసం కార్ట్ తనిఖీ చేస్తున్నాను |
| Placing the order you said yes to | जिस ऑर्डर पर आपने हाँ कहा, वह कर रहा हूँ | మీరు అవును అన్న ఆర్డర్ చేస్తున్నాను |
| Checking the order | ऑर्डर देख रहा हूँ | ఆర్డర్ చూస్తున్నాను |
| Cancelling the order | ऑर्डर रद्द कर रहा हूँ | ఆర్డర్ రద్దు చేస్తున్నాను |
| What I heard | मैंने जो सुना | నేను విన్నది |
| One moment. | एक पल। | ఒక్క క్షణం. |
| Stop reading | पढ़ना बंद करो | చదవడం ఆపు |
| Read it to me | मुझे पढ़कर सुनाओ | నాకు చదివి వినిపించు |
| This order went through although the answer was cut off. It is not ordered twice. | जवाब कट गया था, फिर भी यह ऑर्डर हो गया। दो बार ऑर्डर नहीं हुआ है। | జవాబు మధ్యలో ఆగినా ఈ ఆర్డర్ అయింది. రెండుసార్లు ఆర్డర్ కాలేదు. |
| {seconds} seconds | {seconds} सेकंड | {seconds} సెకన్లు |
| {seconds} seconds, {price} for the thinking | {seconds} सेकंड, सोचने का खर्च {price} | {seconds} సెకన్లు, ఆలోచించడానికి ఖర్చు {price} |
| Show dishes | डिश दिखाओ | వంటకాలు చూపించు |
| Read all | पूरा पढ़ो | మొత్తం చదువు |
| {checked} dishes checked, {fit} fit | {checked} डिश जाँचीं, {fit} ठीक | {checked} వంటకాలు చూశాను, {fit} సరిపోతాయి |
| {checked} dish checked, {fit} fit | {checked} डिश जाँची, {fit} ठीक | {checked} వంటకం చూశాను, {fit} సరిపోతాయి |
| What I did, {count} step | मैंने क्या किया, {count} कदम | నేను చేసింది, {count} అడుగు |
| What I did, {count} steps | मैंने क्या किया, {count} कदम | నేను చేసింది, {count} అడుగులు |
| Start new | नया शुरू करो | కొత్తగా మొదలుపెట్టు |
| Dishes that fit | ठीक बैठने वाली डिश | సరిపోయే వంటకాలు |
| {dish} is in your cart. | {dish} आपके कार्ट में है। | {dish} మీ కార్ట్‌లో ఉంది. |
| {count} {dish} now. | अब {count} {dish}। | ఇప్పుడు {count} {dish}. |
| {dish} is out of your cart. | {dish} आपके कार्ट से हट गया। | {dish} మీ కార్ట్ నుంచి తీసేశాను. |
| Your message | आपका संदेश | మీ సందేశం |
| Your next message | आपका अगला संदेश | మీ తర్వాతి సందేశం |
| Change or ask | बदलिए या पूछिए | మార్చండి లేదా అడగండి |
| Say what you feel like, what you never eat, and what it may cost | बताइए क्या मन है, क्या कभी नहीं खाते, और कितने तक का हो | ఏం తినాలని ఉంది, ఏం తినరు, ఎంత ధర వరకు, చెప్పండి |
| One thing first: where are you? Tap your city and I start. | पहले एक बात: आप कहाँ हैं? अपना शहर टैप कीजिए, मैं शुरू करता हूँ। | ముందు ఒక విషయం: మీరు ఎక్కడ ఉన్నారు? మీ నగరం నొక్కండి, మొదలుపెడతాను. |
| I cannot talk with you right now, but I write down what you say. | मैं अभी आपसे बात नहीं कर सकता, पर आप जो कहेंगे लिख लूँगा। | ఇప్పుడు మీతో మాట్లాడలేను, కానీ మీరు చెప్పేది రాసుకుంటాను. |
| I cannot listen right now. Please type your wish. | मैं अभी सुन नहीं सकता। अपनी इच्छा लिख दीजिए। | ఇప్పుడు వినలేను. మీకు కావాల్సింది టైప్ చేయండి. |
| One moment, I am getting ready. | एक पल, मैं तैयार हो रहा हूँ। | ఒక్క క్షణం, సిద్ధమవుతున్నాను. |
| I am listening. Your words appear in the field. | मैं सुन रहा हूँ। आपके शब्द खाने में दिखेंगे। | వింటున్నాను. మీ మాటలు ఈ పెట్టెలో కనిపిస్తాయి. |
| This is what I heard. Check it before you send it. | मैंने यह सुना। भेजने से पहले देख लीजिए। | నేను విన్నది ఇది. పంపే ముందు చూడండి. |
| Checking your session | आपका सत्र देख रहा हूँ | మీ సెషన్ చూస్తున్నాను |
| Still checking your session, one moment. | अभी आपका सत्र देख रहा हूँ, एक पल। | ఇంకా మీ సెషన్ చూస్తున్నాను, ఒక్క క్షణం. |
| Language of your voice | आपकी आवाज़ की भाषा | మీరు మాట్లాడే భాష |
| Language of Genie’s answers | Genie के जवाबों की भाषा | Genie సమాధానాల భాష |
| Same as I speak | जैसे मैं बोलूँ | నేను మాట్లాడే భాష |
| I could not store the language. Please try again. | मैं भाषा सहेज नहीं पाया। फिर से कोशिश कीजिए। | భాషను భద్రపరచలేకపోయాను. మళ్లీ ప్రయత్నించండి. |
| Stop | रुको | ఆపు |
| Send | भेजो | పంపు |
| Ask Genie | Genie से कहो | Genieని అడుగు |
| Getting ready | तैयार हो रहा हूँ | సిద్ధమవుతున్నాను |
| Listening | सुन रहा हूँ | వింటున్నాను |
| Say it your way. Say “stop” when you are done. | अपने शब्दों में कहिए। हो जाए तो “स्टॉप” कहिए। | మీ మాటల్లో చెప్పండి. అయిపోతే “స్టాప్” అనండి. |
| Thinking | सोच रहा हूँ | ఆలోచిస్తున్నాను |
| I am looking for you. | आपके लिए देख रहा हूँ। | మీ కోసం చూస్తున్నాను. |
| Speaking | बोल रहा हूँ | మాట్లాడుతున్నాను |
| You can interrupt me. | आप मुझे बीच में रोक सकते हैं। | మీరు మధ్యలో ఆపవచ్చు. |
| Turn the microphone off | माइक बंद करो | మైక్ ఆపు |
| Stop listening | सुनना बंद करो | వినడం ఆపు |
| Speak | बोलिए | మాట్లాడండి |
| Voice | आवाज़ | వాయిస్ |
| Before you speak | बोलने से पहले | మాట్లాడే ముందు |
| While you talk, the sound goes to Google. Google may use it to improve its products, and people there may read it. So please say nothing private. | आप बोलते हैं तो आवाज़ Google को जाती है। Google इसे अपने उत्पाद बेहतर बनाने में इस्तेमाल कर सकता है, और वहाँ के लोग इसे पढ़ सकते हैं। इसलिए कोई निजी बात मत कहिए। | మీరు మాట్లాడేటప్పుడు శబ్దం Googleకి వెళ్తుంది. Google దాన్ని తన ఉత్పత్తులను మెరుగుపరచడానికి వాడవచ్చు, అక్కడి వ్యక్తులు చదవవచ్చు. కాబట్టి వ్యక్తిగత విషయాలు చెప్పకండి. |
| Start talking | बोलना शुरू करो | మాట్లాడటం మొదలుపెట్టు |
| Not now | अभी नहीं | ఇప్పుడు కాదు |
| The microphone is off. | माइक बंद है। | మైక్ ఆగింది. |
| I heard nothing for a minute, so the microphone is off. Your cart is still here. | एक मिनट तक कुछ सुनाई नहीं दिया, इसलिए माइक बंद है। आपका कार्ट यहीं है। | ఒక నిమిషం ఏమీ వినిపించలేదు, కాబట్టి మైక్ ఆగింది. మీ కార్ట్ ఇక్కడే ఉంది. |
| You left the page, so the microphone is off. Your cart is still here. | आप पेज से चले गए, इसलिए माइक बंद है। आपका कार्ट यहीं है। | మీరు పేజీ వదిలి వెళ్లారు, కాబట్టి మైక్ ఆగింది. మీ కార్ట్ ఇక్కడే ఉంది. |
| The live voice broke off, and the microphone is off. Your cart is still here. Press the microphone to go on. | लाइव आवाज़ टूट गई और माइक बंद है। आपका कार्ट यहीं है। आगे बढ़ने के लिए माइक दबाइए। | లైవ్ వాయిస్ తెగిపోయింది, మైక్ ఆగింది. మీ కార్ట్ ఇక్కడే ఉంది. కొనసాగడానికి మైక్ నొక్కండి. |
| The browser did not allow the microphone. Allow it in the address bar, or type your wish. | ब्राउज़र ने माइक की अनुमति नहीं दी। ऊपर पते वाली पट्टी में अनुमति दीजिए, या लिख दीजिए। | బ్రౌజర్ మైక్‌ను అనుమతించలేదు. పైన అడ్రస్ బార్‌లో అనుమతించండి, లేదా టైప్ చేయండి. |
| I found no microphone on this device. You can type your wish. | इस डिवाइस पर माइक नहीं मिला। आप लिख सकते हैं। | ఈ పరికరంలో మైక్ కనిపించలేదు. మీరు టైప్ చేయవచ్చు. |
| Voice input is not supported in this browser. | इस ब्राउज़र में बोलकर लिखना नहीं चलता। | ఈ బ్రౌజర్‌లో మాట్లాడి రాయడం పనిచేయదు. |
| Microphone permission was denied. Type your request or allow microphone access. | माइक की अनुमति नहीं मिली। लिख दीजिए या माइक की अनुमति दीजिए। | మైక్ అనుమతి ఇవ్వలేదు. టైప్ చేయండి లేదా మైక్‌కు అనుమతి ఇవ్వండి. |
| No speech was heard. Try speaking closer to the microphone. | कुछ सुनाई नहीं दिया। माइक के पास आकर बोलिए। | ఏమీ వినిపించలేదు. మైక్ దగ్గరగా మాట్లాడండి. |
| No microphone was found on this device. | इस डिवाइस पर माइक नहीं मिला। | ఈ పరికరంలో మైక్ కనిపించలేదు. |
| Browser speech recognition could not finish. You can type your request instead. | ब्राउज़र पूरा सुन नहीं पाया। आप लिख सकते हैं। | బ్రౌజర్ పూర్తిగా వినలేకపోయింది. మీరు టైప్ చేయవచ్చు. |
| Could not start browser speech recognition. | ब्राउज़र सुनना शुरू नहीं कर पाया। | బ్రౌజర్ వినడం మొదలుపెట్టలేకపోయింది. |
| Read aloud is not supported in this browser. | इस ब्राउज़र में पढ़कर सुनाना नहीं चलता। | ఈ బ్రౌజర్‌లో చదివి వినిపించడం పనిచేయదు. |
| Browser speech playback failed. | ब्राउज़र पढ़कर नहीं सुना पाया। | బ్రౌజర్ చదివి వినిపించలేకపోయింది. |
| Browser speech playback is unavailable. | अभी पढ़कर सुनाना नहीं हो सकता। | ఇప్పుడు చదివి వినిపించడం కుదరదు. |
| Placed | ऑर्डर हुआ | ఆర్డర్ అయింది |
| The kitchen has your order. | आपका ऑर्डर रसोई के पास है। | మీ ఆర్డర్ వంటగదికి చేరింది. |
| Accepted | मंज़ूर | ఒప్పుకున్నారు |
| The kitchen said yes. | रसोई ने हाँ कह दी। | వంటగది అవును అంది. |
| Cooking | पक रहा है | వండుతున్నారు |
| Your food is being made. | आपका खाना बन रहा है। | మీ భోజనం తయారవుతోంది. |
| On the way | रास्ते में | దారిలో ఉంది |
| Your food is on the road. | आपका खाना रास्ते में है। | మీ భోజనం దారిలో ఉంది. |
| Delivered | पहुँच गया | చేరింది |
| Enjoy your meal. | खाने का मज़ा लीजिए। | హాయిగా భోంచేయండి. |
| Cancelled | रद्द | రద్దయింది |
| Nothing will be cooked. | कुछ नहीं पकेगा। | ఏమీ వండరు. |
| A simulated kitchen, faster than real life. | यह नकली रसोई है, असल से तेज़। | ఇది అనుకరణ వంటగది, నిజం కంటే వేగంగా నడుస్తుంది. |
| Middle of {city} | {city} का बीच | {city} మధ్య భాగం |
| Direct line, not the road. Simulated ride. | सीधी रेखा, सड़क नहीं। नकली सफ़र। | నేరుగా ఉన్న గీత, రోడ్డు కాదు. అనుకరణ ప్రయాణం. |
| Why {minutes} minutes | {minutes} मिनट क्यों | {minutes} నిమిషాలు ఎందుకు |
| {minutes} min cooking | {minutes} मिनट पकने में | వండడానికి {minutes} నిమి. |
| {minutes} min on the way, {km} km | {minutes} मिनट रास्ते में, {km} कि.मी. | దారిలో {minutes} నిమి., {km} కి.మీ. |
| Shown faster than real life: {eta} minutes in {shown}. | असल से तेज़ दिखाया है: {eta} मिनट {shown} में। | నిజం కంటే వేగంగా చూపిస్తున్నాం: {eta} నిమిషాలు {shown}లో. |
| {status}: {km} km, {minutes} min left. | {status}: {km} कि.मी., {minutes} मिनट बाकी। | {status}: {km} కి.మీ., {minutes} నిమి. మిగిలాయి. |
| Order route map | ऑर्डर का नक्शा | ఆర్డర్ మార్గం మ్యాప్ |
| {km} km | {km} कि.मी. | {km} కి.మీ. |
| {total}, what you ordered | {total}, आपने क्या मँगाया | {total}, మీరు ఆర్డర్ చేసినవి |
| Order number {id} | ऑर्डर नंबर {id} | ఆర్డర్ నంబర్ {id} |
| Order something else | कुछ और मँगाओ | ఇంకేదైనా ఆర్డర్ చేయి |
| Ordered at {time} | {time} पर ऑर्डर किया | {time}కి ఆర్డర్ చేశారు |
| Ordered | ऑर्डर का समय | ఆర్డర్ సమయం |
| Time it needs | लगने वाला समय | పట్టే సమయం |
| Time it needed | लगा समय | పట్టిన సమయం |
| About {minutes} min | लगभग {minutes} मिनट | సుమారు {minutes} నిమిషాలు |
| Brought to | कहाँ पहुँचाया | ఎక్కడికి |
| So far | अब तक | ఇప్పటివరకు |
| Order number | ऑर्डर नंबर | ఆర్డర్ నంబర్ |
| What was checked | क्या-क्या जाँचा | ఏమేం తనిఖీ చేశాం |
| I cannot see what is in your cart right now. Please try again. | मैं अभी आपका कार्ट नहीं देख पा रहा। फिर से कोशिश कीजिए। | ఇప్పుడు మీ కార్ట్ చూడలేకపోతున్నాను. మళ్లీ ప్రయత్నించండి. |
| a kitchen | एक रसोई | ఒక వంటగది |
| Order this again | यही फिर मँगाओ | ఇదే మళ్లీ ఆర్డర్ చేయి |
| Your cart is not empty | आपका कार्ट ख़ाली नहीं है | మీ కార్ట్ ఖాళీగా లేదు |
| It holds dishes from {place}. This order would take their place. | उसमें {place} की डिश हैं। यह ऑर्डर उनकी जगह ले लेगा। | అందులో {place} వంటకాలు ఉన్నాయి. ఈ ఆర్డర్ వాటి స్థానంలోకి వస్తుంది. |
| Not possible today | आज नहीं हो सकता | ఈ రోజు కుదరదు |
| Dishes for now | अभी के लिए डिश | ఇప్పటికి వంటకాలు |
| No orders yet | अभी कोई ऑर्डर नहीं | ఇంకా ఆర్డర్లు లేవు |
| Your first one will stand here, with its bill and where it is. | आपका पहला ऑर्डर यहाँ दिखेगा, बिल के साथ और वह कहाँ है। | మీ మొదటి ఆర్డర్ ఇక్కడ కనిపిస్తుంది, బిల్లుతో, ఎక్కడ ఉందో సహా. |
| Tell Genie what you want | Genie को बताओ क्या चाहिए | ఏం కావాలో Genieకి చెప్పు |
| Browse kitchens | रसोइयाँ देखो | వంటగదులు చూడు |
| Your orders | आपके ऑर्डर | మీ ఆర్డర్లు |
| All orders | सब ऑर्डर | అన్ని ఆర్డర్లు |
| Looking for your orders | आपके ऑर्डर देख रहा हूँ | మీ ఆర్డర్లు చూస్తున్నాను |
| Still looking for your orders, one moment. | अभी आपके ऑर्डर देख रहा हूँ, एक पल। | ఇంకా మీ ఆర్డర్లు చూస్తున్నాను, ఒక్క క్షణం. |
| Your orders did not load | आपके ऑर्डर नहीं खुले | మీ ఆర్డర్లు తెరుచుకోలేదు |
| {count} order | {count} ऑर्डर | {count} ఆర్డర్ |
| {count} orders | {count} ऑर्डर | {count} ఆర్డర్లు |
| , {count} on the way | , {count} रास्ते में | , {count} దారిలో |
| Tell me once | एक बार बता दीजिए | ఒక్కసారి చెప్పండి |
| Welcome back | फिर से स्वागत है | మళ్లీ స్వాగతం |
| Your city, your diet and what you never eat stay with you, on every device and in other assistants. | आपका शहर, खान-पान और परहेज़ हर डिवाइस पर और दूसरे असिस्टेंट में भी आपके साथ रहते हैं। | మీ నగరం, ఆహార నియమం, మీరు తిననివి ప్రతి పరికరంలో, ఇతర అసిస్టెంట్లలో కూడా మీతోనే ఉంటాయి. |
| Your rules, your usual dishes and your orders are waiting. | आपके नियम, आपकी पसंदीदा डिश और आपके ऑर्डर इंतज़ार कर रहे हैं। | మీ నియమాలు, మీరు ఎప్పుడూ తీసుకునే వంటకాలు, మీ ఆర్డర్లు ఎదురుచూస్తున్నాయి. |
| This comes with you | यह आपके साथ आएगा | ఇవి మీతో వస్తాయి |
| You are logged in | आप लॉग इन हैं | మీరు లాగిన్ అయ్యారు |
| As {email} | {email} के रूप में | {email}గా |
| Order something | कुछ मँगाओ | ఏదైనా ఆర్డర్ చేయి |
| Your name | आपका नाम | మీ పేరు |
| Email | ईमेल | ఈమెయిల్ |
| Password | पासवर्ड | పాస్‌వర్డ్ |
| At least {count} characters | कम से कम {count} अक्षर | కనీసం {count} అక్షరాలు |
| Which language should Genie answer in? | Genie किस भाषा में जवाब दे? | Genie ఏ భాషలో సమాధానం ఇవ్వాలి? |
| Take my rules along | मेरे नियम साथ ले चलो | నా నియమాలు వెంట తీసుకెళ్లు |
| Create my account | मेरा खाता बनाओ | నా ఖాతా సృష్టించు |
| Forgot your password? | पासवर्ड भूल गए? | పాస్‌వర్డ్ మర్చిపోయారా? |
| It happens | कोई बात नहीं | పర్వాలేదు |
| A link in a mail lets you set a new password. Your rules and orders stay as they are. | मेल में आए लिंक से आप नया पासवर्ड बना सकते हैं। आपके नियम और ऑर्डर वैसे ही रहेंगे। | మెయిల్‌లో వచ్చే లింక్‌తో కొత్త పాస్‌వర్డ్ పెట్టుకోవచ్చు. మీ నియమాలు, ఆర్డర్లు అలాగే ఉంటాయి. |
| Look into your mail | अपना मेल देखिए | మీ మెయిల్ చూడండి |
| If this address has an account, a link is on its way. It works once, for 30 minutes. | अगर इस पते का खाता है, तो लिंक भेजा जा रहा है। वह एक ही बार चलेगा, 30 मिनट तक। | ఈ అడ్రస్‌కు ఖాతా ఉంటే, లింక్ వస్తోంది. అది ఒక్కసారే, 30 నిమిషాల వరకే పనిచేస్తుంది. |
| Nothing there after a few minutes? Look into the spam folder too. For one address I send at most three mails an hour. | कुछ मिनट बाद भी नहीं आया? स्पैम फ़ोल्डर भी देखिए। एक पते पर मैं एक घंटे में ज़्यादा से ज़्यादा तीन मेल भेजता हूँ। | కొన్ని నిమిషాల తర్వాత కూడా రాలేదా? స్పామ్ ఫోల్డర్ కూడా చూడండి. ఒక అడ్రస్‌కు గంటలో గరిష్ఠంగా మూడు మెయిల్స్ పంపుతాను. |
| Back to log in | लॉग इन पर वापस | తిరిగి లాగిన్‌కు |
| Send me a link | लिंक भेजो | లింక్ పంపు |
| Send me a new link | नया लिंक भेजो | కొత్త లింక్ పంపు |
| That did not work. Check your email. | काम नहीं हुआ। अपना ईमेल देखिए। | అది కుదరలేదు. మీ ఈమెయిల్ చూడండి. |
| New password | नया पासवर्ड | కొత్త పాస్‌వర్డ్ |
| A fresh start | नई शुरुआत | కొత్త ఆరంభం |
| After this you are logged out everywhere, and all your keys for other assistants end. | इसके बाद आप हर जगह से लॉग आउट हो जाएँगे, और दूसरे असिस्टेंट की सारी कुंजियाँ बंद हो जाएँगी। | ఇది అయ్యాక మీరు అన్ని చోట్లా లాగ్ అవుట్ అవుతారు, ఇతర అసిస్టెంట్ల కీలన్నీ ఆగిపోతాయి. |
| This link no longer works | यह लिंक अब नहीं चलता | ఈ లింక్ ఇక పనిచేయదు |
| A link works once, for 30 minutes. Ask for a new one. | लिंक एक ही बार चलता है, 30 मिनट तक। नया लिंक माँगिए। | లింక్ ఒక్కసారే, 30 నిమిషాల వరకే పనిచేస్తుంది. కొత్తది అడగండి. |
| Your new password is set | आपका नया पासवर्ड बन गया | మీ కొత్త పాస్‌వర్డ్ సిద్ధం |
| You are logged out everywhere. All your keys for other assistants have ended, so make new ones in your profile. | आप हर जगह से लॉग आउट हो गए हैं। दूसरे असिस्टेंट की सारी कुंजियाँ बंद हो गई हैं, इसलिए प्रोफ़ाइल में नई बनाइए। | మీరు అన్ని చోట్లా లాగ్ అవుట్ అయ్యారు. ఇతర అసిస్టెంట్ల కీలన్నీ ఆగిపోయాయి, కాబట్టి ప్రొఫైల్‌లో కొత్తవి చేసుకోండి. |
| Set a new password | नया पासवर्ड बनाइए | కొత్త పాస్‌వర్డ్ పెట్టండి |
| Save the new password | नया पासवर्ड सेव करो | కొత్త పాస్‌వర్డ్ సేవ్ చేయి |
| That did not work. Try to log in with the new password before you ask for another link. | काम नहीं हुआ। दूसरा लिंक माँगने से पहले नए पासवर्ड से लॉग इन करके देखिए। | అది కుదరలేదు. మరో లింక్ అడిగే ముందు కొత్త పాస్‌వర్డ్‌తో లాగిన్ అయి చూడండి. |
| I got no answer. Try to log in with the new password before you ask for another link. | मुझे जवाब नहीं मिला। दूसरा लिंक माँगने से पहले नए पासवर्ड से लॉग इन करके देखिए। | నాకు జవాబు రాలేదు. మరో లింక్ అడిగే ముందు కొత్త పాస్‌వర్డ్‌తో లాగిన్ అయి చూడండి. |
| I have an account | मेरा खाता है | నాకు ఖాతా ఉంది |
| I am new here | मैं यहाँ नया हूँ | నేను ఇక్కడ కొత్త |
| I cannot reach the server. Check your connection and try again. | मैं सर्वर तक नहीं पहुँच पा रहा। अपना कनेक्शन देखकर फिर कोशिश कीजिए। | సర్వర్‌ను చేరుకోలేకపోతున్నాను. మీ కనెక్షన్ చూసి మళ్లీ ప్రయత్నించండి. |
| Your account is ready, but your rules did not come with you yet. Press the button again, I keep them until then. | आपका खाता तैयार है, पर आपके नियम अभी साथ नहीं आए। बटन फिर दबाइए, तब तक मैं उन्हें संभाले रखता हूँ। | మీ ఖాతా సిద్ధంగా ఉంది, కానీ మీ నియమాలు ఇంకా రాలేదు. బటన్ మళ్లీ నొక్కండి, అప్పటివరకు వాటిని ఉంచుతాను. |
| That did not work. Check your email and password. | यह नहीं हुआ। अपना ईमेल और पासवर्ड देखिए। | అది కుదరలేదు. మీ ఈమెయిల్, పాస్‌వర్డ్ చూడండి. |
| Invalid email or password | ईमेल या पासवर्ड गलत है। | ఈమెయిల్ లేదా పాస్‌వర్డ్ తప్పు. |
| User already exists. Use another email. | इस ईमेल से खाता पहले से है। दूसरा ईमेल लीजिए या लॉग इन कीजिए। | ఈ ఈమెయిల్‌తో ఖాతా ఇప్పటికే ఉంది. వేరే ఈమెయిల్ వాడండి లేదా లాగిన్ అవ్వండి. |
| What you eat | आप क्या खाते हैं | మీరు ఏం తింటారు |
| Where and how much | कहाँ और कितना | ఎక్కడ, ఎంత |
| Choose | चुनिए | ఎంచుకోండి |
| Cities did not load. | शहर नहीं खुले। | నగరాలు తెరుచుకోలేదు. |
| Address | पता | చిరునామా |
| Arrival times are measured to your place. | पहुँचने का समय आपकी जगह तक नापा जाता है। | చేరే సమయం మీ ఇంటి వరకు లెక్కిస్తాను. |
| Arrival times are measured to the middle of the city. | पहुँचने का समय शहर के बीच तक नापा जाता है। | చేరే సమయం నగరం మధ్య వరకు లెక్కిస్తాను. |
| Forget my place | मेरी जगह भूल जाओ | నా స్థానం మర్చిపో |
| Measure to where I am | जहाँ मैं हूँ वहाँ तक नापो | నేను ఉన్న చోటి వరకు లెక్కించు |
| Genie answers in | Genie के जवाब की भाषा | Genie సమాధానం ఇచ్చే భాష |
| Counts from the next answer. You can speak and type in any language. | अगले जवाब से लागू। आप किसी भी भाषा में बोल और लिख सकते हैं। | తర్వాతి సమాధానం నుంచి వర్తిస్తుంది. మీరు ఏ భాషలోనైనా మాట్లాడవచ్చు, టైప్ చేయవచ్చు. |
| Saved at {time}. It counts from the next bill. | {time} पर सहेजा। अगले बिल से लागू। | {time}కి భద్రపరిచాను. తర్వాతి బిల్లు నుంచి వర్తిస్తుంది. |
| Save my rules | मेरे नियम सहेजो | నా నియమాలు భద్రపరచు |
| Looking up your rules | आपके नियम देख रहा हूँ | మీ నియమాలు చూస్తున్నాను |
| Still looking up your rules, one moment. | अभी आपके नियम देख रहा हूँ, एक पल। | ఇంకా మీ నియమాలు చూస్తున్నాను, ఒక్క క్షణం. |
| Your rules did not load | आपके नियम नहीं खुले | మీ నియమాలు తెరుచుకోలేదు |
| I could not find your place. I measure to the middle of the city then. | आपकी जगह नहीं मिली। तो मैं शहर के बीच तक नापता हूँ। | మీ స్థానం కనిపించలేదు. అయితే నగరం మధ్య వరకు లెక్కిస్తాను. |
| Choose your city first. | पहले अपना शहर चुनिए। | ముందు మీ నగరం ఎంచుకోండి. |
| Write your address too, the place alone does not tell a rider the door. | अपना पता भी लिखिए, सिर्फ़ जगह से डिलीवरी वाले को दरवाज़ा नहीं मिलता। | మీ చిరునామా కూడా రాయండి, స్థానం ఒక్కటే ఉంటే డెలివరీ వ్యక్తికి తలుపు తెలియదు. |
| You are a guest | आप मेहमान हैं | మీరు అతిథి |
| Logged in as {email} | {email} से लॉग इन | {email}తో లాగిన్ అయ్యారు |
| Your rules live in this browser only. Sign up and they stay with you. | आपके नियम सिर्फ़ इस ब्राउज़र में हैं। साइन अप कीजिए तो वे आपके साथ रहेंगे। | మీ నియమాలు ఈ బ్రౌజర్‌లోనే ఉన్నాయి. సైన్ అప్ చేస్తే అవి మీతో ఉంటాయి. |
| Your orders and rules stay with your account. | आपके ऑर्डर और नियम आपके खाते के साथ रहते हैं। | మీ ఆర్డర్లు, నియమాలు మీ ఖాతాతో ఉంటాయి. |
| Forget me here | मुझे यहाँ भूल जाओ | నన్ను ఇక్కడ మర్చిపో |
| Log out | लॉग आउट | లాగౌట్ |
| You are still logged in. I could not reach the server, please try again. | आप अभी भी लॉग इन हैं। मैं सर्वर तक नहीं पहुँच पाया, फिर से कोशिश कीजिए। | మీరు ఇంకా లాగిన్‌లోనే ఉన్నారు. సర్వర్‌ను చేరుకోలేకపోయాను, మళ్లీ ప్రయత్నించండి. |
| {fitting} of {dishes} dishes fit these rules. | {dishes} में से {fitting} डिश इन नियमों पर ठीक हैं। | {dishes} వంటకాల్లో {fitting} ఈ నియమాలకు సరిపోతాయి. |
| {fitting} of {dishes} dishes in {city} fit these rules. | {city} की {dishes} में से {fitting} डिश इन नियमों पर ठीक हैं। | {city}లోని {dishes} వంటకాల్లో {fitting} ఈ నియమాలకు సరిపోతాయి. |
| Food choices did not load | खाने के विकल्प नहीं खुले | ఆహార ఎంపికలు తెరుచుకోలేదు |
| Could not load diets and allergens. Please try again. | खान-पान और एलर्जी की सूची नहीं खुली। फिर से कोशिश कीजिए। | ఆహార నియమాలు, అలర్జీ పదార్థాలు తెరుచుకోలేదు. మళ్లీ ప్రయత్నించండి. |
| Looking up food choices | खाने के विकल्प देख रहा हूँ | ఆహార ఎంపికలు చూస్తున్నాను |
| Still looking up food choices, one moment. | अभी खाने के विकल्प देख रहा हूँ, एक पल। | ఇంకా ఆహార ఎంపికలు చూస్తున్నాను, ఒక్క క్షణం. |
| Order from another assistant | दूसरे असिस्टेंट से ऑर्डर | వేరే అసిస్టెంట్ నుంచి ఆర్డర్ |
| Connect an assistant | असिस्टेंट जोड़ें | అసిస్టెంట్‌ను కనెక్ట్ చేయి |
| In Claude, paste this address, sign in, and allow. Keys below are for terminal tools and editors. | Claude में यह पता डालकर लॉग इन कीजिए और अनुमति दीजिए। नीचे की कुंजियाँ टर्मिनल और एडिटर के लिए हैं। | Claudeలో ఈ చిరునామా ఇచ్చి లాగిన్ అయ్యి అనుమతించండి. కింది కీలు టెర్మినల్, ఎడిటర్ల కోసం. |
| Want to order from Claude next time? | अगली बार Claude से मँगाना चाहते हैं? | తర్వాతి సారి Claude నుంచి ఆర్డర్ చేయాలనుకుంటున్నారా? |
| Use this address to connect an assistant with your Twiggy rules. If it asks for an API key, you can make one here. | अपने Twiggy नियमों के साथ किसी असिस्टेंट को जोड़ने के लिए यह पता इस्तेमाल करें। अगर वह API key माँगे, तो आप यहाँ बना सकते हैं। | మీ Twiggy నియమాలతో ఒక అసిస్టెంట్‌ను కలపడానికి ఈ చిరునామా వాడండి. అది API key అడిగితే, ఇక్కడ తయారు చేసుకోవచ్చు. |
| Copy | कॉपी | కాపీ |
| Address copied | पता कॉपी हुआ | చిరునామా కాపీ అయింది |
| Key copied | कुंजी कॉपी हुई | కీ కాపీ అయింది |
| The browser did not let me copy. Mark it and copy it by hand. | ब्राउज़र ने कॉपी नहीं करने दिया। चुनकर खुद कॉपी कीजिए। | బ్రౌజర్ కాపీ చేయనివ్వలేదు. ఎంచుకుని మీరే కాపీ చేయండి. |
| {count} key ended. An assistant that used one has no way in any more. | {count} कुंजी बंद हुई। उससे चलने वाला असिस्टेंट अब अंदर नहीं आ सकता। | {count} కీ ముగిసింది. దాన్ని వాడిన అసిస్టెంట్‌కు ఇక ప్రవేశం లేదు. |
| {count} keys ended. An assistant that used one has no way in any more. | {count} कुंजियाँ बंद हुईं। उनसे चलने वाला असिस्टेंट अब अंदर नहीं आ सकता। | {count} కీలు ముగిశాయి. వాటిని వాడిన అసిస్టెంట్‌కు ఇక ప్రవేశం లేదు. |
| A key belongs to an account. Sign up and you can make one. | कुंजी खाते की होती है। साइन अप कीजिए, फिर बना सकते हैं। | కీ ఖాతాకు చెందుతుంది. సైన్ అప్ చేస్తే ఒకటి తయారు చేసుకోవచ్చు. |
| I show this key only now. It works until {time}. | यह कुंजी मैं सिर्फ़ अभी दिखाता हूँ। यह {time} तक चलेगी। | ఈ కీని ఇప్పుడు మాత్రమే చూపిస్తాను. ఇది {time} వరకు పనిచేస్తుంది. |
| Running | चल रहा है | నడుస్తోంది |
| Done | हो गया | అయింది |
| Did not work | काम नहीं हुआ | పని జరగలేదు |
| Refused: {reason} | मना हुआ: {reason} | కుదరలేదు: {reason} |
| {count} dish in the cart | कार्ट में {count} डिश | కార్ట్‌లో {count} వంటకం |
| {count} dishes in the cart | कार्ट में {count} डिश | కార్ట్‌లో {count} వంటకాలు |
| at {time} | समय {time} | సమయం {time} |
| Your keys | आपकी कुंजियाँ | మీ కీలు |
| Made {time} | बनाई: {time} | చేసింది: {time} |
| Valid until {time} | {time} तक चलेगी | {time} వరకు పనిచేస్తుంది |
| End this key | यह कुंजी बंद करो | ఈ కీ ముగించు |
| That key has ended. An assistant that used it has no way in any more. | वह कुंजी बंद हो गई। जो सहायक उसे इस्तेमाल करता था, वह अब अंदर नहीं आ सकता। | ఆ కీ ముగిసింది. దాన్ని వాడిన సహాయకుడు ఇక లోపలికి రాలేడు. |
| No key yet, so no other assistant can order for you. | अभी कोई कुंजी नहीं है, इसलिए कोई और सहायक आपके लिए ऑर्डर नहीं कर सकता। | ఇంకా కీ లేదు, కాబట్టి వేరే సహాయకుడు మీ కోసం ఆర్డర్ చేయలేడు. |
| About Twiggy Genie | Twiggy Genie के बारे में | Twiggy Genie గురించి |
| Docs | दस्तावेज़ | పత్రాలు |
| Safety | सुरक्षा | భద్రత |
| Privacy | निजता | గోప్యత |
| Terms | शर्तें | నిబంధనలు |
| Make another key | एक और कुंजी बनाओ | ఇంకో కీ తయారు చేయి |
| Make a key | कुंजी बनाओ | కీ తయారు చేయి |
| End all keys | सब कुंजियाँ बंद करो | అన్ని కీలు ముగించు |
| Pages | पेज | పేజీలు |
| Skip to content | सीधे सामग्री पर जाओ | నేరుగా విషయానికి వెళ్లు |
| Twiggy Genie, start | Twiggy Genie, शुरुआत | Twiggy Genie, మొదలు |
| Order | मँगाओ | ఆర్డర్ |
| Browse | देखो | చూడు |
| Group | ग्रुप | గ్రూప్ |
| Orders | ऑर्डर | ఆర్డర్లు |
| Profile | प्रोफ़ाइल | ప్రొఫైల్ |
| {page}, {count} dish in the cart | {page}, कार्ट में {count} डिश | {page}, కార్ట్‌లో {count} వంటకం |
| {page}, {count} dishes in the cart | {page}, कार्ट में {count} डिश | {page}, కార్ట్‌లో {count} వంటకాలు |
| Look around | आस-पास देखिए | చుట్టూ చూడండి |
| Order together | साथ में ऑर्डर | కలిసి ఆర్డర్ |
| Your account | आपका खाता | మీ ఖాతా |
| Or sign up | या साइन अप | లేదా సైన్ అప్ |
| Rules, bill and order | नियम, बिल और ऑर्डर | నియమాలు, బిల్లు, ఆర్డర్ |
| What now | अब क्या | ఇప్పుడు ఏమిటి |
| Check your connection. | अपना कनेक्शन देखिए। | మీ కనెక్షన్ చూడండి. |
| This page broke | यह पेज टूट गया | ఈ పేజీ ఆగిపోయింది |
| Your cart and your orders are safe on the server. Nothing was ordered by this. | आपका कार्ट और ऑर्डर सर्वर पर सुरक्षित हैं। इससे कुछ ऑर्डर नहीं हुआ। | మీ కార్ట్, ఆర్డర్లు సర్వర్‌లో భద్రంగా ఉన్నాయి. దీనితో ఏమీ ఆర్డర్ కాలేదు. |
| One step back | एक कदम पीछे | ఒక అడుగు వెనక్కి |
| Most of the time a second try is enough. | ज़्यादातर दूसरी कोशिश काफ़ी होती है। | చాలావరకు రెండో ప్రయత్నం చాలు. |
| {label}, still working. | {label}, अभी चल रहा है। | {label}, ఇంకా నడుస్తోంది. |
| Demo: you are playing the kitchen of this one order. | डेमो: आप इस एक ऑर्डर की रसोई चला रहे हैं। | డెమో: మీరు ఈ ఒక్క ఆర్డర్ వంటగదిని నడుపుతున్నారు. |
| Kitchen screen | रसोई की स्क्रीन | వంటగది స్క్రీన్ |
| Open a running order and press “Play the kitchen in a second window” to get a kitchen link. | लिंक पाने के लिए चलते ऑर्डर पर “दूसरी विंडो में रसोई चलाओ” दबाइए। | వంటగది లింక్ కోసం నడుస్తున్న ఆర్డర్‌లో “రెండో విండోలో వంటగది నడుపు” నొక్కండి. |
| Ticket closed | टिकट बंद | టికెట్ మూసివేశారు |
| Kitchen ticket | रसोई का टिकट | వంటగది టికెట్ |
| Answer the requests below ({seconds} s before simulated kitchen answers). | नीचे के अनुरोधों का जवाब दीजिए (नकली रसोई के जवाब से {seconds} सेकंड पहले)। | కింది అభ్యర్థనలకు జవాబు ఇవ్వండి (నకిలీ వంటగది జవాబుకు {seconds} సెకన్లు ముందు). |
| Answer each request below. | नीचे हर अनुरोध का जवाब दीजिए। | కింది ప్రతి అభ్యర్థనకు జవాబు ఇవ్వండి. |
| Clock paused: waiting for the customer to cook as it is or cancel. | घड़ी रुकी है: ग्राहक के “जैसा है वैसा बनाओ” या “रद्द करो” चुनने का इंतज़ार। | గడియారం ఆగింది: కస్టమర్ ఉన్నది ఉన్నట్టుగా వండాలా లేక రద్దు చేయాలా అని ఎంచుకునే వరకు. |
| No kitchen requests on this dish. | इस डिश पर रसोई के लिए कोई अनुरोध नहीं। | ఈ వంటకంపై వంటగది అభ్యర్థనలు ఏవీ లేవు. |
| Can do | हो सकता है | చేయగలం |
| Can’t do | नहीं हो सकता | చేయలేం |
| Can’t | नहीं हो सकता | చేయలేం |
| Ask the kitchen ({count}) | रसोई से कहो ({count}) | వంటగదిని అడుగు ({count}) |
| Ask ({count}) | कहो ({count}) | అడుగు ({count}) |
| Ask the kitchen | रसोई से कहो | వంటగదిని అడుగు |
| Ask the kitchen for {dish} | {dish} के लिए रसोई से कहो | {dish} కోసం వంటగదిని అడుగు |
| Saved. It counts from the next bill. | सहेजा गया। अगले बिल से लागू होगा। | భద్రపరిచాము. తర్వాతి బిల్లు నుంచి వర్తిస్తుంది. |
| Kitchen requests for {dish} | {dish} के लिए रसोई से अनुरोध | {dish} కోసం వంటగది అభ్యర్థనలు |
| No onion | प्याज़ नहीं | ఉల్లిపాయ వద్దు |
| No garlic | लहसुन नहीं | వెల్లుల్లి వద్దు |
| Less oil | कम तेल | తక్కువ నూనె |
| Less spicy | कम तीखा | తక్కువ కారం |
| Extra spicy | ज़्यादा तीखा | ఎక్కువ కారం |
| Gravy separate | ग्रेवी अलग | గ్రేవీ విడిగా |
| Own words for {dish} (up to {max} characters) | {dish} के लिए अपने शब्द (ज़्यादा से ज़्यादा {max} अक्षर) | {dish} కోసం మీ మాటలు ({max} అక్షరాల వరకు) |
| Own words (80 characters max) | अपने शब्द (अधिकतम 80 अक्षर) | మీ మాటలు (గరిష్ఠంగా 80 అక్షరాలు) |
| Add | जोड़ो | చేర్చు |
| An allergy belongs to your food rules, not a kitchen request. Your rules are open. | एलर्जी आपके खाने के नियमों में आती है, रसोई के अनुरोध में नहीं। आपके नियम खुल गए हैं। | అలర్జీ మీ ఆహార నియమాలకు చెందుతుంది, వంటగది అభ్యర్థనకు కాదు. మీ నియమాలు తెరిచాను. |
| Remove {request} | {request} हटाओ | {request} తీసివేయి |
| At most {max} requests per dish. | हर डिश पर ज़्यादा से ज़्यादा {max} अनुरोध। | ఒక్కో వంటకానికి గరిష్ఠంగా {max} అభ్యర్థనలు. |
| Waiting for kitchen | रसोई का इंतज़ार | వంటగది కోసం వేచి ఉంది |
| kitchen screen | रसोई की स्क्रीन | వంటగది స్క్రీన్ |
| simulated kitchen | नकली रसोई | నకిలీ వంటగది |
| Can do ({who}) | हो सकता है ({who}) | చేయగలం ({who}) |
| Can’t do ({who}) | नहीं हो सकता ({who}) | చేయలేం ({who}) |
| The kitchen cannot do one of your requests. The clock is paused. | रसोई आपका एक अनुरोध पूरा नहीं कर सकती। घड़ी रुक गई है। | వంటగది మీ ఒక అభ్యర్థనను చేయలేదు. గడియారం ఆగింది. |
| Cook it as it is | जैसा है वैसा बनाओ | ఉన్నట్టుగానే వండండి |
| Cancel | रद्द करो | రద్దు చేయి |
| Kitchen requests | रसोई के अनुरोध | వంటగది అభ్యర్థనలు |
| Play the kitchen in a second window | दूसरी विंडो में रसोई चलाओ | రెండో విండోలో వంటగది నడుపు |
| Open kitchen screen | रसोई स्क्रीन खोलो | వంటగది స్క్రీన్ తెరువు |
| Missing dish | डिश नहीं आई | వంటకం రాలేదు |
| Wrong dish | गलत डिश आई | తప్పు వంటకం వచ్చింది |
| Request not followed | अनुरोध नहीं माना गया | అభ్యర్థన పాటించలేదు |
| Against my food rules | मेरे खाने के नियम के खिलाफ़ | నా ఆహార నియమాలకు విరుద్ధం |
| Arrived late | देर से पहुँचा | ఆలస్యంగా వచ్చింది |
| Something else | कुछ और | ఇంకేదో |
| Simulated refund | नकली रिफ़ंड | నకిలీ రీఫండ్ |
| Recorded only (no refund) | सिर्फ़ दर्ज हुआ (रिफ़ंड नहीं) | నమోదు మాత్రమే (రీఫండ్ లేదు) |
| Sent to a person | इंसान के पास भेजा गया | మనిషికి పంపబడింది |
| Delivery check | डिलीवरी की जाँच | డెలివరీ తనిఖీ |
| Did everything come as you asked? | क्या सब कुछ वैसा ही आया जैसा आपने कहा था? | అన్నీ మీరు అడిగినట్టే వచ్చాయా? |
| Yes | हाँ | అవును |
| Something is wrong | कुछ गड़बड़ है | ఏదో తప్పు జరిగింది |
| Marked: everything came as you asked. | दर्ज हो गया: सब कुछ आपके कहे अनुसार आया। | నమోదైంది: అన్నీ మీరు అడిగినట్టే వచ్చాయి. |
| Tell us what happened | बताइए क्या हुआ | ఏం జరిగిందో చెప్పండి |
| Close | बंद करो | మూసివేయి |
| 1. Tap the dish | 1. डिश चुनिए | 1. వంటకం ఎంచుకోండి |
| 2. Tap what happened | 2. क्या हुआ चुनिए | 2. ఏం జరిగిందో ఎంచుకోండి |
| Which kitchen request? | रसोई का कौन-सा अनुरोध? | ఏ వంటగది అభ్యర్థన? |
| Details (optional) | विवरण (वैकल्पिक) | వివరాలు (ఐచ్ఛికం) |
| What arrived or what went wrong | क्या आया या क्या गड़बड़ हुई | ఏం వచ్చింది లేదా ఏం తప్పు జరిగింది |
| Check the rule | नियम जाँचो | నియమం చూడు |
| Report another issue | एक और समस्या बताओ | మరో సమస్య చెప్పు |
| Case file {id} | फ़ाइल {id} | కేసు ఫైల్ {id} |
| Rule {rule} | नियम {rule} | నియమం {rule} |
| This demo has no support team. | इस डेमो में कोई सहायता टीम नहीं है। | ఈ డెమోలో సపోర్ట్ టీమ్ లేదు. |
| Marked for a person at {time}. This demo has no support team. | {time} पर इंसान के लिए दर्ज किया गया। इस डेमो में कोई सहायता टीम नहीं है। | {time} వద్ద మనిషి పరిశీలనకు గుర్తించబడింది. ఈ డెమోలో సపోర్ట్ టీమ్ లేదు. |
| I disagree | मैं सहमत नहीं हूँ | నేను అంగీకరించను |
| How ranking works | रैंकिंग कैसे तय होती है | ర్యాంకింగ్ ఎలా నిర్ణయిస్తారు |
| Switch to {price} | {price} वाली लो | {price} దానికి మార్చు |
| Cancel at no cost up to {seconds} seconds after yes. | हाँ के बाद {seconds} सेकंड तक बिना खर्च रद्द करें। | అవును అన్న తర్వాత {seconds} సెకన్ల వరకు ఖర్చు లేకుండా రద్దు చేయవచ్చు. |
| {seconds} seconds left to cancel at no cost. | बिना खर्च रद्द करने के {seconds} सेकंड बाकी हैं। | ఖర్చు లేకుండా రద్దు చేయడానికి ఇంకా {seconds} సెకన్లు ఉన్నాయి. |
| Demo record across {orders} answered orders: {right} of {dishes} dishes right, {kept} of {requests} requests kept. | इस डेमो के {orders} उत्तरित ऑर्डर का रिकॉर्ड: {dishes} में से {right} डिश सही, {requests} में से {kept} अनुरोध पूरे। | ఈ డెమోలో జవాబు ఇచ్చిన {orders} ఆర్డర్ల రికార్డు: {dishes} వంటకాల్లో {right} సరిగ్గా వచ్చాయి, {requests} అభ్యర్థనల్లో {kept} పాటించారు. |
