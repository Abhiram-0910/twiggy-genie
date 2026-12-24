/** Dashes, colons, quotes and brackets are pauses. A hyphen inside a word, a time like 7:30 and an apostrophe are not. */
const PAUSE = /(?<!\d):|:(?!\d)|[–—―−()[\]{}"“”„«»*_~|@•]|(?<![\p{L}\p{M}])'|'(?![\p{L}\p{M}])|-/gu;

const JOINS = '(?:and|or|aur|ya|mariyu|leda|और|या|మరియు|లేదా)';
/** A line that ends or begins with "and", a comma or a list dash goes on with the line before it: "allergic to dairy,\neggs". Any other new line is a new sentence. */
const onOneLine = (text: string) => text
  .replace(new RegExp(`(:|[,&+]|(?<![\\p{L}\\p{M}])${JOINS})\\s*\\n\\s*(?:(?:[-*•]|\\d+[.)])\\s+)?`, 'gu'), '$1 ')
  .replace(new RegExp(`\\s*\\n\\s*(?=(?:[,&+]|${JOINS}(?![\\p{L}\\p{M}])))`, 'gu'), ' ')
  .replace(/\s*\n\s*(?:[-*•]|\d+[.)])\s+/g, ', ').replace(/\s*\n\s*/g, '. ');

/**
 * The one way in which every word list reads a message: lower case, digits 0 to 9, 1,000 as 1000, one space between words.
 * Sentence ends and commas stay, every pause becomes `pause`. A list that reads the raw text misses "allergic to: dairy".
 */
export const plain = (message: string, pause = ' '): string => onOneLine(message.normalize('NFC').toLowerCase())
  .replace(/[०-९]/g, (digit) => String(digit.charCodeAt(0) - 0x0966)).replace(/[౦-౯]/g, (digit) => String(digit.charCodeAt(0) - 0x0c66))
  .replace(/[\u200b-\u200d\ufe0f]/gu, '').replace(/[’‘`´]/g, "'").replaceAll('？', '?').replaceAll('…', '.')
  .replace(/(\d),(?=\d{2,3}(?!\d))/g, '$1').replace(/(?<=[\p{L}\p{M}\d])-(?=[\p{L}\p{M}\d])/gu, ' ')
  .replace(PAUSE, ` ${pause} `).replace(/\s+/g, ' ').trim();
