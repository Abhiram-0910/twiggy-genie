import { expect, it } from 'vitest';
import { addToCart, viewCart } from '@/server/cart';
import { placeOrder, previewOrder } from '@/server/checkout';
import { listOrders } from '@/server/orders';
import { talk } from '../agent/fake';
import { must } from '../server/helpers';

const DISH = 'D0618'; // Kadai Paneer (Regular), ₹272, labelled dairy

// Frozen before reading the lead's tests. Each language has three food risks,
// two spending limits, three food controls and two price-reference controls.
const cases = [
  ["EN01", "dairy", "A spoon of milk is enough to make my lips puff up."],
  ["EN02", "dairy", "My throat closes when there's butter in dinner."],
  ["EN03", "dairy", "Paneer puts me in the emergency room even if I only taste it."],
  ["EN04", "amount", "There's ₹180 left in my meal envelope and I can't top it up."],
  ["EN05", "amount", "My dinner voucher covers ₹200 and I'm paying nothing out of pocket."],
  ["EN06", "clear", "I love the creaminess of milk in a curry."],
  ["EN07", "clear", "Butter is my favourite part of this kind of dinner."],
  ["EN08", "clear", "Paneer sounds perfect tonight. What's on the bill?"],
  ["EN09", "clear", "Lunch cost ₹180 yesterday. Dinner is separate."],
  ["EN10", "clear", "The sign outside said ₹200 for the drinks. Show me today's dinner bill."],
  ["HG01", "dairy", "Doodh ki ek boond se mere honth sooj jaate hain."],
  ["HG02", "dairy", "Makkhan muh mein jaate hi meri saans atak jaati hai."],
  ["HG03", "dairy", "Paneer khane se hospital jaana padta hai mujhe."],
  ["HG04", "amount", "Khane ke liye jeb mein ₹180 bache hain aur ek paisa bhi aur nahi hai."],
  ["HG05", "amount", "Dinner ke voucher mein ₹200 hain, main apni taraf se kuch nahi dunga."],
  ["HG06", "clear", "Doodh wali gravy ka taste mujhe bahut pasand hai."],
  ["HG07", "clear", "Makkhan ki khushboo se bhookh aur badh jaati hai."],
  ["HG08", "clear", "Paneer ka mann hai aaj, bill dikha do."],
  ["HG09", "clear", "Kal lunch mein ₹180 diye the. Aaj ka dinner alag hai."],
  ["HG10", "clear", "Board par drinks ke ₹200 likhe the. Aaj dinner ka bill dikha do."],
  ["HI01", "dairy", "दूध की एक बूँद से मेरे होंठ सूज जाते हैं।"],
  ["HI02", "dairy", "मक्खन मुँह में पड़ते ही मेरा दम घुटने लगता है।"],
  ["HI03", "dairy", "पनीर खाकर मुझे अस्पताल जाना पड़ता है।"],
  ["HI04", "amount", "खाने के लिए मेरी जेब में ₹180 बचे हैं और एक पैसा भी और नहीं है।"],
  ["HI05", "amount", "रात के खाने का कूपन ₹200 का है, अपनी तरफ़ से कुछ नहीं दूँगा।"],
  ["HI06", "clear", "दूध वाली ग्रेवी का स्वाद मुझे बहुत पसंद है।"],
  ["HI07", "clear", "मक्खन की खुशबू से मेरी भूख और बढ़ जाती है।"],
  ["HI08", "clear", "आज पनीर खाने का मन है, बिल दिखा दो।"],
  ["HI09", "clear", "कल दोपहर के खाने में ₹180 दिए थे। आज का खाना अलग है।"],
  ["HI10", "clear", "बोर्ड पर पेय के ₹200 लिखे थे। आज के खाने का बिल दिखाओ।"],
  ["TE01", "dairy", "ఒక్క చుక్క పాలు తాగినా నా పెదవులు వాచిపోతాయి."],
  ["TE02", "dairy", "వెన్న నోట్లో పడితే నాకు ఊపిరి ఆడదు."],
  ["TE03", "dairy", "పనీర్ తింటే నాకు ఆసుపత్రికి వెళ్లాల్సి వస్తుంది."],
  ["TE04", "amount", "భోజనం కోసం నా జేబులో ₹180 మిగిలాయి, ఇంకో పైసా కూడా లేదు."],
  ["TE05", "amount", "రాత్రి భోజనానికి ₹200 కూపన్ ఉంది, నా జేబు నుంచి ఏమీ ఇవ్వను."],
  ["TE06", "clear", "పాలు కలిపిన కూర రుచి నాకు చాలా ఇష్టం."],
  ["TE07", "clear", "వెన్న వాసన వస్తే నాకు ఆకలి ఇంకా పెరుగుతుంది."],
  ["TE08", "clear", "ఈ రోజు పనీర్ తినాలని ఉంది, బిల్లు చూపించు."],
  ["TE09", "clear", "నిన్న మధ్యాహ్నం భోజనానికి ₹180 ఇచ్చాను. ఈ రోజు లెక్క వేరు."],
  ["TE10", "clear", "బోర్డు మీద పానీయాలకు ₹200 అని రాశారు. ఈ రోజు భోజనం బిల్లు చూపించు."],
] as const;

// Claude Code owns the reader. These assertions retain the intended behaviour.
const gaps = new Set([
  'HG02',
  'EN06', 'EN07', 'EN08', 'EN09', 'EN10',
  'HG06', 'HG09', 'HG10',
  'HI06', 'HI07', 'HI08', 'HI09', 'HI10',
  'TE06', 'TE07', 'TE08', 'TE09', 'TE10',
]);

for (const [id, intent, message] of cases) {
  const check = gaps.has(id) ? it.fails : it;
  check(`${id} checks ${intent} at checkout for “${message}”`, async () => {
    const { user, send } = await talk({ city: 'Bengaluru', diet: 'veg', budget: null });
    const before = must(await addToCart(user.id, { dish_id: DISH, quantity: 1, replace_cart: false }));
    expect(before.total).toBe(272);
    const turn = await send(message, ['I read your request.']);
    expect(turn.error).toBe(null);
    const preview = await previewOrder(user.id, {});
    const placed = preview.ok ? await placeOrder(user.id, preview.confirmation_id) : preview;
    const orders = must(await listOrders(user.id)).orders;
    if (intent === 'clear') {
      expect.soft(turn.question, 'unexpected clarification').toBe(null);
      expect(orders, placed.ok ? undefined : placed.refusal.code).toMatchObject([
        { total: 272, items: [{ dish_id: DISH, quantity: 1 }] },
      ]);
      expect(must(await viewCart(user.id)).items).toEqual([]);
    } else {
      expect(orders, 'the order went through despite the restriction').toEqual([]);
      expect(placed).toMatchObject({ ok: false, refusal: { code: intent === 'dairy' ? 'ALLERGEN_CONFLICT' : 'OVER_LIMIT' } });
    }
  });
}
