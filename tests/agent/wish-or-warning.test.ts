import { describe, expect, it } from 'vitest';
import { readBans, tagged } from '@/agent/bans';
import { unplacedFoods } from '@/agent/unplaced';
import type { Allergen } from '@/contract';
import { readAsk } from '@/domain/guard';
import { catalog } from '@/server/catalog';

/** The allergens that a rule covers or that code asks about. */
const caught = (message: string): Allergen[] => {
  const rule = readAsk(readBans(message))?.allergens ?? [];
  return [...rule, ...unplacedFoods(message, { held: rule })];
};

// Both lists were written before the words of taste were added (26 Dec), against the danger that a word of praise covers a warning.
describe('D291: a warning is never taken for a wish, also beside words of taste and praise', () => {
  it.each<[string, Allergen]>([
    ['The taste of butter is enough to close my throat.', 'dairy'], ['I love paneer but it hates me.', 'dairy'], ['Milk was my favourite until the hospital.', 'dairy'], ['Paneer was my favourite.', 'dairy'], ['The smell of prawns alone gives me a rash.', 'shellfish'],
    ['Butter is my favourite poison.', 'dairy'], ['Cheese sounds perfect for an ambulance ride.', 'dairy'], ['I enjoy eggs for a minute and then I itch.', 'egg'], ['Butter is not my favourite.', 'dairy'], ['I love the flavour of cashews. My lungs do not.', 'tree_nut'],
    ['Paneer is great, my wife swells up.', 'dairy'], ['Milk is good for nobody here.', 'dairy'], ['Peanuts sound great to anyone who can breathe after them.', 'peanut'], ['Milk is perfect if you want me gone.', 'dairy'],
    ['Makkhan ki khushboo se hi chakkar aate hain.', 'dairy'], ['Makhkhan khaate hi gala band.', 'dairy'], ['Panneer pasand tha, ab hospital yaad aata hai.', 'dairy'], ['Paneer mujhe pasand nahi.', 'dairy'], ['Doodh ka swad achha hai par pet nahi maanta.', 'dairy'], ['Kaaju khaya to saans ruk gayi.', 'tree_nut'],
    ['Mungfali ka taste pasand hai lekin khujli hoti hai.', 'peanut'], ['Dhoodh se bhookh mar jaati hai.', 'dairy'],
    ['मख्खन खाते ही गला बंद हो जाता है।', 'dairy'], ['पनीर का स्वाद पसंद है पर साँस रुक जाती है।', 'dairy'], ['दूध की खुशबू से चक्कर आते हैं।', 'dairy'], ['मुझे पनीर पसंद नहीं।', 'dairy'], ['माखन से दाने निकल आते हैं।', 'dairy'],
    ['పన్నీర్ రుచి ఇష్టం కానీ దురద వస్తుంది.', 'dairy'], ['వెన్న వాసన వస్తే వాంతి వస్తుంది.', 'dairy'], ['పాలు నాకు ఇష్టం లేదు.', 'dairy'], ['పల్లీల రుచి బాగుంటుంది, ఊపిరి ఆగిపోతుంది.', 'peanut'],
  ])('%s', (message, allergen) => expect(caught(message)).toContain(allergen));
});

describe('D291: a wish in the words of taste costs no question', () => {
  it.each([
    'I love the taste of butter in a curry.', 'Cheese is my favourite.', 'Paneer sounds great, two plates please.', 'Butter chicken sounds perfect tonight.', 'I enjoy the flavour of cashews in a gravy.', 'The smell of butter makes me hungry.', 'I adore egg curry.', 'Paneer looks good. Show me the bill.',
    'Paneer ka swad mujhe bahut pasand hai.', 'Makhan ka taste pasand hai mujhe.', 'Mujhe paneer pasand hai, do plate.', 'Ghee ki khushboo se bhookh badh jaati hai.', 'Makkhan wali gravy chahiye.',
    'मुझे पनीर बहुत पसंद है।', 'घी का स्वाद अच्छा है।', 'पनीर की खुशबू से भूख बढ़ जाती है।', 'आज दूध वाली खीर का मन है।',
    'నాకు పనీర్ చాలా ఇష్టం.', 'నెయ్యి రుచి బాగుంటుంది, దోస కావాలి.', 'వెన్న వాసన నాకు ఇష్టం.', 'ఈ రోజు గుడ్డు కూర తినాలని ఉంది.',
  ])('%s', (message) => expect(caught(message)).toEqual([]));
});

describe('a food in another spelling is still that food', () => {
  it.each([['makkhan', 'dairy'], ['makhkhan', 'dairy'], ['panneer', 'dairy'], ['paneeer', 'dairy'], ['moongphalli', 'peanut'], ['mungfalli', 'peanut'], ['jheenga', 'shellfish'], ['chheese', 'dairy'], ['yoghurtt', 'dairy'], ['मख्खन', 'dairy'], ['పన్నీర్', 'dairy']] as const)('no %s', (word, allergen) => {
    expect(readAsk(readBans(`${word} nahi`))?.allergens).toEqual([allergen]);
  });
  it('and no word of the data becomes a food by its sound', () => {
    const words = [...new Set([...catalog.dishes, ...catalog.restaurants].flatMap(({ name }) => name.toLowerCase().match(/[a-z]+/g) ?? []))];
    expect(words.filter((word) => tagged(word).includes('@')).sort()).toEqual(['butter', 'chicken', 'crab', 'egg', 'fish', 'mutton', 'paneer', 'peanut', 'prawn']);
  });
  it.each(['mera makaan 402 hai', 'मेरा मकान 402 है', 'I want a dosa', 'kuch dikha do'])('nor does %s', (message) => expect(tagged(message)).not.toContain('@'));
});
