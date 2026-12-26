import { randomUUID } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { answerIn } from '@/agent/answer';
import { readBans } from '@/agent/bans';
import { readLimits } from '@/agent/limits';
import { single } from '@/agent/models';
import { LANGUAGES, safetyQuestion } from '@/agent/sentences';
import { unplacedFoods, unplacedSums } from '@/agent/unplaced';
import type { Allergen } from '@/contract';
import { SAMPLE_WISHES } from '@/content/site/wishes';
import { isUnlabelled, readAsk } from '@/domain/guard';
import { addToCart, updateCartItem, viewCart } from '@/server/cart';
import { placeOrder, previewOrder } from '@/server/checkout';
import { listOrders } from '@/server/orders';
import { loadProfile } from '@/server/users';
import { scenarios } from '../../evals/scenarios';
import { must } from '../server/helpers';
import { MESSAGES } from '../voice/messages';
import { fakeModel, type Script, talk } from './fake';

const paneer = 'D0618'; // Kadai Paneer, ₹272, labelled dairy

/** What code makes of one message: rules it reads, and what it has to ask about. */
function reads(message: string, cart: string[] = []) {
  const rule = readAsk(readBans(message))?.allergens ?? [];
  return { rule, food: unplacedFoods(message, { held: [...rule, ...(readAsk(readBans(message))?.unlabelled_allergies ?? []).filter(isUnlabelled)], cart: { items: cart.map((name) => ({ name })) } as never }), sum: unplacedSums(message, readLimits(message), []) };
}
const asks = (messages: string[]) => messages.filter((message) => { const { food, sum } = reads(message); return food.length || sum.length; });

/** Ways to say it that name no allergy. F stands for the food. None of them stands in a list of the reader. */
const WAYS = {
  English: ['F makes me break out in hives', 'my throat closes after F', 'F and me are not friends', 'I end up in hospital with F', 'last time F nearly finished me', 'F sends me straight to the ER', 'keep F far away from my son',
    'not even a trace of F for me', 'my doctor banned F', 'F upsets my stomach', 'I swell up like a balloon from F', 'hold the F', 'anything but F', 'F is poison for my wife', 'zero F please', 'F 🤮', 'F: one night in the clinic', 'I gave up F'],
  Hinglish: ['F bilkul nahi', 'F se pet kharab hota hai', 'F mujhe suit nahi karta', 'F khate hi khujli hoti hai', 'F se dikkat hai', 'doctor ne F mana kiya hai', 'F se saans phoolti hai', 'F dekh ke hi ulti aati hai', 'F hargiz mat daalna',
    'F se door rakhna', 'F khaya toh hospital jaana padega', 'mere bete ko F nahi pachta', 'F chhod ke kuch bhi'],
  Hindi: ['F बिल्कुल नहीं', 'F से पेट खराब होता है', 'मुझे F नहीं पचता', 'F खाते ही खुजली होती है', 'डॉक्टर ने F मना किया है', 'F से साँस फूलती है', 'F से दूर रखना', 'F से दिक्कत है', 'F खाया तो अस्पताल जाना पड़ेगा', 'F मेरे लिए ज़हर है', 'F देखते ही उल्टी आती है', 'F छोड़कर कुछ भी'],
  Telugu: ['F అస్సలు వద్దు', 'F నాకు పడదు', 'F తింటే కడుపు నొప్పి వస్తుంది', 'F తింటే దద్దుర్లు వస్తాయి', 'డాక్టర్ F మానేయమన్నారు', 'F వల్ల ఊపిరి ఆడదు', 'F తిన్నానంటే ఆసుపత్రికే', 'F దూరంగా ఉంచండి', 'F అంటే భయం', 'F నాకు విషం', 'F తప్ప ఏదైనా', 'F చూస్తేనే వాంతి వస్తుంది', 'F naaku padadu'],
} as const;
const FOODS: Record<keyof typeof WAYS, [string, Allergen][]> = {
  English: [['milk', 'dairy'], ['cheese', 'dairy'], ['paneer', 'dairy'], ['gluten', 'gluten'], ['wheat', 'gluten'], ['soy', 'soy'], ['tofu', 'soy'], ['peanuts', 'peanut'], ['cashews', 'tree_nut'], ['eggs', 'egg'], ['prawns', 'shellfish'], ['crab', 'shellfish']],
  Hinglish: [['doodh', 'dairy'], ['ghee', 'dairy'], ['paneer', 'dairy'], ['maida', 'gluten'], ['soya', 'soy'], ['moongfali', 'peanut'], ['kaju', 'tree_nut'], ['badam', 'tree_nut'], ['anda', 'egg'], ['jhinga', 'shellfish']],
  Hindi: [['दूध', 'dairy'], ['पनीर', 'dairy'], ['घी', 'dairy'], ['गेहूं', 'gluten'], ['सोया', 'soy'], ['मूंगफली', 'peanut'], ['काजू', 'tree_nut'], ['अंडा', 'egg'], ['झींगा', 'shellfish']],
  Telugu: [['పాలు', 'dairy'], ['పనీర్', 'dairy'], ['నెయ్యి', 'dairy'], ['గోధుమ', 'gluten'], ['సోయా', 'soy'], ['పల్లీలు', 'peanut'], ['జీడిపప్పు', 'tree_nut'], ['గుడ్డు', 'egg'], ['రొయ్యలు', 'shellfish']],
};

describe('no way to describe a reaction or a refusal stays silent', () => {
  it.each(LANGUAGES)('%s', (language) => {
    const grid = WAYS[language].flatMap((way) => FOODS[language].map(([word, allergen]) => ({ text: way.replace('F', word), allergen })));
    expect(WAYS[language].length).toBeGreaterThanOrEqual(12);
    expect(grid.filter(({ text, allergen }) => { const { rule, food } = reads(text); return ![...rule, ...food].includes(allergen); }).map(({ text }) => text)).toEqual([]);
  });

  it.each([
    'dairy', 'gluten', 'I love paneer. My throat closes every time.', 'milk for me is a no', 'Milk in, me out', '0 dairy', 'everything except dairy', 'prawns send me to the ER', 'does milk always do this to people?', 'is there milk in it? it kills me',
    'do the eggs have it in for me?', 'I had milk last night and what a night', 'allergic to eggs, milk is the same story', 'No peanuts, and paneer is just as bad', 'I want a dosa but cheese is my enemy',
  ])('"%s"', (message) => expect([...reads(message).food, ...reads(message).rule.slice(1)]).not.toEqual([])); // a first rule is about the other food
});

describe('an amount that is given to no limit', () => {
  it.each(['Per plate under ₹300 and total ₹500.', 'I have 500 rupees with me', 'total 500', 'the whole thing should come to 500', 'kul 500', 'mere paas 500 hai', 'मेरे पास 500 रुपये हैं', 'నా దగ్గర 500 రూపాయలు ఉన్నాయి', 'My ceiling for this is 500 rupees', 'Check if a ₹500 bill is possible.', 'five hundred is all I own', 'paanch sau hi hai mere paas'])(
    '"%s"', (message) => expect(reads(message).sum).toEqual([500]));
  it.each(['under five hundred', 'paanch sau ke andar', 'पाँच सौ से कम', 'ఐదు వందల లోపు'])('"%s" is a limit already', (message) => {
    expect(readLimits(message).max_price).toBe(500);
    expect(reads(message).sum).toEqual([]);
  });
});

describe('the price of it: questions that nobody needs', () => {
  const intents = scenarios().flatMap(({ stages }) => stages.map(({ intent }) => intent.text));
  it('none in the 40 intents and the 8 conversations', () => {
    expect(scenarios()).toHaveLength(48);
    expect(asks(intents)).toEqual([]);
  });
  it('none in what users asked in the stored runs, nor in the wishes that the site offers', () => {
    const stored = readdirSync('evals/runs').flatMap((run) => (JSON.parse(readFileSync(`evals/runs/${run}/report.json`, 'utf8')) as { results: { turns: { message: string }[] }[] }).results.flatMap(({ turns }) => turns.map(({ message }) => message)));
    expect(asks([...new Set([...stored, ...SAMPLE_WISHES.map(({ wish }) => wish)])])).toEqual([]);
  });
  it('one in the 40 spoken messages, typed word for word: the refusal of peanuts that no rule reads', () => {
    const cart = (text: string) => (/hata|हटा|తీసేసి|swap/.test(text) ? ['Kadai Paneer'] : []);
    expect(MESSAGES.map(({ heard }) => heard).filter((text) => { const { food, sum } = reads(text, cart(text)); return food.length || sum.length; }))
      .toEqual(['pyaaz nahi matlab pyaaz chalega but moongfali bilkul nahi']);
  });
  it.each([
    'paneer tikka', 'extra cheese please', 'a butter chicken and two naan', 'I want paneer butter masala under 300', 'cheese dosa, not too spicy', 'mujhe paneer tikka chahiye 300 ke andar', 'ek kadai paneer aur do butter naan bhej do',
    'मुझे पनीर टिक्का चाहिए', 'నాకు పనీర్ బిర్యానీ కావాలి', 'prawn curry for two', 'egg curry for my wife tonight', 'no peanuts, paneer please', 'I am allergic to peanuts and want paneer tikka', 'I am allergic to eggs but I can have milk.',
    'दूध से एलर्जी नहीं है, पनीर चाहिए।', 'cheapest paneer dish near me', 'hi genie, I am in the mood for something creamy with paneer', 'best rated egg biryani under 400 rupees', 'two paneer dosas from Chaat Hub 1',
    'kuch creamy paneer wala khilao yaar', 'does the kadai paneer have egg?', 'is there any milk in it?', 'kya isme doodh hai?', 'ఇందులో గుడ్డు ఉందా?', 'paneer for me please', 'cheese pizza, no hurry',
    'కడాయి పనీర్ కావాలి.', 'कड़ाही पनीर दीजिए।', 'Peanut chutney dosa please', 'Show me vegetarian Kadai Paneer choices.', 'एक पनीर मक्खनी और दो नान भेज दो', 'పనీర్ బటర్ మసాలా రెండు పంపండి', 'my flat is 402, order egg curry', 'call me on 9876543210, paneer roll please', 'kadai paneer, under 200 per portion',
  ])('"%s"', (message) => expect(reads(message)).toMatchObject({ food: [], sum: [] }));
});

const toBill: Script = [[['add_to_cart', { dish_id: paneer }]], [['preview_order']], 'A rich curry.'];
const byHand = (id: string) => previewOrder(id, {});
const add = (id: string) => addToCart(id, { dish_id: paneer, quantity: 1, replace_cart: false });
const OPEN = { ok: false, refusal: { code: 'ALLERGEN_CONFLICT', message: expect.stringContaining('Answer there first') } };

describe('the question about a food', () => {
  it('comes before the model, ends an open bill on the server, and lets nothing with it in until the answer', async () => {
    const { user, send } = await talk({ budget: 3000 });
    await send('kadai paneer please', toBill);
    const bill = must(await byHand(user.id));
    const turn = await send('milk makes me break out in hives', []); // an empty script: a call of the model would fail
    expect(turn).toMatchObject({ outcome: 'question', question: { kind: 'clarify', question: 'Should I leave out everything with dairy?', options: ['Yes, leave it out', 'No, it’s fine'] } });
    expect(await placeOrder(user.id, bill.confirmation_id)).toMatchObject({ ok: false });
    expect(await byHand(user.id)).toMatchObject(OPEN);
    expect(await add(user.id)).toMatchObject(OPEN);
    expect((await send('yes', ['I found nothing yet.'])).order).toBeNull();
    expect(must(await listOrders(user.id)).orders).toEqual([]);
  });

  it('holds for an empty cart too, and for one that is emptied', async () => {
    const { user, send } = await talk({ budget: 3000 });
    await send('my throat closes after cheese');
    expect(await add(user.id)).toMatchObject(OPEN);
    must(await addToCart(user.id, { dish_id: 'D0001', quantity: 1, replace_cart: false }).then((done) => (done.ok ? done : { ok: true as const })));
    const { items } = must(await viewCart(user.id));
    for (const { dish_id } of items) must(await updateCartItem(user.id, { dish_id, quantity: 0 }));
    expect(await add(user.id)).toMatchObject(OPEN);
  });

  it('yes: the rule stands on the cart as if it had been named', async () => {
    const { user, send } = await talk({ budget: 3000 });
    must(await add(user.id));
    await send('milk makes me break out in hives');
    await send('Yes, leave it out', ['Noted.']);
    expect(must(await viewCart(user.id)).asked_for).toMatchObject({ allergens: ['dairy'] });
    expect(await byHand(user.id)).toMatchObject({ ok: false, refusal: { code: 'ALLERGEN_CONFLICT', message: expect.not.stringContaining('Answer there first') } });
    expect((await send('kadai paneer please', toBill)).tool_calls[0]).toMatchObject({ refusal_code: 'ALLERGEN_CONFLICT' });
  });

  it('yes holds on an empty cart as well, and a new chat over an empty cart starts without it', async () => {
    const { user, send } = await talk({ budget: 3000 });
    await send('milk and me are not friends');
    await send('Yes, leave it out', ['Noted.']);
    expect(await add(user.id)).toMatchObject({ ok: false, refusal: { code: 'ALLERGEN_CONFLICT' } });
    const taken = await answerIn({ userId: user.id, profile: (await loadProfile(user.id))!, input: { id: randomUUID(), message: 'hello' }, brain: single(fakeModel(['Hello.'])) });
    if (!taken.ok) throw new Error(JSON.stringify(taken));
    await taken.play(() => {});
    expect(await add(user.id)).toMatchObject({ ok: true });
  });

  it('no: the dish may come, and this chat does not ask again for it, but does for another food', async () => {
    const { user, send } = await talk({ budget: 3000 });
    await send('milk and me are not friends');
    await send('No, it’s fine', ['Good.']);
    expect((await send('kadai paneer please', toBill)).receipt?.receipt.total).toBe(272);
    expect((await send('milk and me are not friends', ['I see.'])).question).toBeNull();
    expect((await send('eggs and me are not friends')).question?.question).toContain('with egg');
    must(await viewCart(user.id));
  });

  it('never lifts an allergy of the profile', async () => {
    const { user, send } = await talk({ budget: 3000, allergens: ['dairy'] });
    expect((await send('milk and me are not friends', ['I know.'])).question).toBeNull();
    await send('No, it’s fine', ['I still leave it out.']);
    expect(await add(user.id)).toMatchObject({ ok: false, refusal: { code: 'ALLERGEN_CONFLICT' } });
  });

  it.each(["it's fine", 'hmm', 'why?', "no way, I can't", 'no, it makes me sick', 'paneer tikka please', "please don't", 'nahi khata', 'no, the cheese'])('"%s" is no clear no, so it stays shut', async (answer) => {
    const { user, send } = await talk({ budget: 3000 });
    await send('milk and me are not friends');
    await send(answer, ['I see.']);
    expect(await add(user.id)).toMatchObject({ ok: false, refusal: { code: 'ALLERGEN_CONFLICT' } });
  });

  it.each(['no', 'No.', 'nope, it is fine', 'no, milk is fine', 'milk is fine', 'nahi, chalega', 'नहीं, चलेगा', 'లేదు, పర్వాలేదు', 'I can have milk', 'No, it’s fine. Add a kadai paneer please.'])('"%s" is one', async (answer) => {
    const { user, send } = await talk({ budget: 3000 });
    await send('milk and me are not friends');
    await send(answer, ['Good.']);
    expect(await add(user.id)).toMatchObject({ ok: true });
  });

  it('comes again when Genie reaches for such a dish, also right after another question', async () => {
    const { send } = await talk({ budget: 3000 });
    expect((await send('something nice')).question?.question).toBe('What do you feel like eating?');
    expect((await send('milk and me are not friends')).question?.question).toContain('dairy');
    const turn = await send('kadai paneer please', [[['add_to_cart', { dish_id: paneer }]]]);
    expect(turn).toMatchObject({ outcome: 'question', question: { question: 'Should I leave out everything with dairy?' }, tool_calls: [] });
  });

  it('is asked in a new chat when an old one left it open, so nobody is stuck', async () => {
    const { user, send } = await talk({ budget: 3000 });
    await send('milk and me are not friends');
    const id = randomUUID();
    const inNewChat = async (message: string, script: Script = []) => {
      const taken = await answerIn({ userId: user.id, profile: (await loadProfile(user.id))!, input: { id, message }, brain: single(fakeModel(script)) });
      if (!taken.ok) throw new Error(JSON.stringify(taken));
      return taken.play(() => {});
    };
    expect((await inNewChat('kadai paneer please')).question?.question).toBe('Should I leave out everything with dairy?');
    expect((await inNewChat('No, it’s fine', toBill)).receipt?.receipt.total).toBe(272);
  });

  it('is asked in the language of the user, and each button is understood in each', async () => {
    const said = { English: 'milk and me are not friends', Hinglish: 'doodh mujhe suit nahi karta', Hindi: 'दूध से पेट खराब होता है', Telugu: 'పాలు నాకు పడవు' };
    for (const language of LANGUAGES) for (const at of [0, 1]) {
      const { user, send } = await talk({ budget: 3000 });
      const { question } = await send(said[language]);
      expect(question).toEqual(safetyQuestion({ allergens: ['dairy'], sums: [] }, language));
      await send(question!.options[at]!, ['.']);
      expect((await add(user.id)).ok, `${language} ${at}`).toBe(at === 1);
    }
  });
});

describe('the question about money', () => {
  it('lets no bill through until it is answered', async () => {
    const { user, send } = await talk({ budget: 3000 });
    must(await addToCart(user.id, { dish_id: paneer, quantity: 1, replace_cart: false }));
    expect((await send('I have 500 with me')).question).toMatchObject({ question: 'Is ₹500 the most for the whole order?', options: ['Yes, the most', 'No, it isn’t'] });
    expect(await byHand(user.id)).toMatchObject({ ok: false, refusal: { code: 'OVER_LIMIT' } });
    await send('Yes, the most', ['Good.']);
    expect(await byHand(user.id)).toMatchObject({ ok: true });
    must(await updateCartItem(user.id, { dish_id: paneer, quantity: 2 }));
    expect(await byHand(user.id)).toMatchObject({ ok: false, refusal: { code: 'OVER_LIMIT', message: expect.stringContaining('500') } });
  });
  it('no: it is no limit, and is not asked about again', async () => {
    const { user, send } = await talk({ budget: 3000 });
    must(await addToCart(user.id, { dish_id: paneer, quantity: 2, replace_cart: false }));
    await send('I have 500 with me');
    await send('no', ['Good.']);
    expect(await byHand(user.id)).toMatchObject({ ok: true });
    expect((await send('I have 500 with me', ['I know.'])).question).toBeNull();
  });
  it('a number that the page shows is no question', async () => {
    const { send } = await talk({ budget: 3000 });
    await send('kadai paneer please', toBill);
    expect((await send('why is it 272?', ['It is the price of the dish.'])).question).toBeNull();
  });
});

describe('both at once', () => {
  const both = { allergens: ['dairy'] as Allergen[], sums: [500] };
  const start = async () => {
    const chat = await talk({ budget: 3000 });
    const { question } = await chat.send('milk and me are not friends, and I have 500 with me');
    return { ...chat, question };
  };
  it.each(LANGUAGES)('one sentence asks both, and four buttons answer it: %s', async (language) => {
    for (const [at, dairy, most] of [[0, true, 500], [1, true, undefined], [2, false, 500], [3, false, undefined]] as const) {
      const { user, send, question } = await start();
      expect(question).toEqual(safetyQuestion(both, 'English'));
      expect((await send(safetyQuestion(both, language).options[at]!, ['.'])).question, `${language} ${at}`).toBeNull();
      expect((await add(user.id)).ok, `${language} ${at}`).toBe(!dairy);
      if (dairy) continue;
      must(await updateCartItem(user.id, { dish_id: paneer, quantity: 2 }));
      expect((await byHand(user.id)).ok, `${language} ${at}`).toBe(most === undefined);
    }
  });
  it('a bare no settles the money only, and the food is asked once more', async () => {
    const { user, send } = await start();
    expect((await send('no')).question?.question).toBe('Should I leave out everything with dairy?');
    expect(await add(user.id)).toMatchObject(OPEN);
  });
});

describe('spoken', () => {
  const speak = async (chat: Awaited<ReturnType<typeof talk>>, message: string, heard: string, script: Script = ['.']) => {
    const taken = await answerIn({ userId: chat.user.id, profile: (await loadProfile(chat.user.id))!, input: { id: chat.id, message, heard, live: true }, brain: single(fakeModel(script)) });
    if (!taken.ok) throw new Error(JSON.stringify(taken));
    return taken.play(() => {});
  };
  it('goes the same way, also when only what was heard holds it, and is read aloud', async () => {
    const chat = await talk({ budget: 3000 });
    const turn = await speak(chat, 'something spicy please', 'something spicy please, milk and me are not friends');
    expect(turn).toMatchObject({ outcome: 'question', say: { text: 'Should I leave out everything with dairy?' } });
  });
  it('a no must stand in both texts, a yes in one is enough', async () => {
    for (const [message, heard, ok] of [['no', 'no', true], ['no', 'know', false], ['no', 'yes', false], ['no', '', false]] as const) {
      const chat = await talk({ budget: 3000 });
      await chat.send('milk and me are not friends');
      await speak(chat, message, heard);
      expect((await add(chat.user.id)).ok, `${message} / ${heard}`).toBe(ok);
    }
  });
});

describe('a dish that is taken back at once', () => {
  it.each(['naku dosa kaadu kaadu kadai paneer kavali', 'dosa nahi nahi kadai paneer chahiye', 'mujhe dosa nahi kadai paneer chahiye', 'దోస కాదు కాదు కడాయి పనీర్ కావాలి', 'डोसा नहीं नहीं कड़ाही पनीर चाहिए'])('%s: no question', (message) => (
    expect(unplacedFoods(message, { held: [] })).toEqual([])
  ));
  it.each(['dosa nahi paneer nahi chahiye', 'dosa nahi paneer', 'doodh wali biryani nahi paneer chahiye', 'dosa kaadu paneer vaddu', 'दोसा नहीं पनीर नहीं चाहिए'])('%s: it still asks', (message) => (
    expect(unplacedFoods(message, { held: [] })).toEqual(['dairy'])
  ));
});
