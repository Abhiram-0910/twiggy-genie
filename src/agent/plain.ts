/** Dashes, colons, quotes and brackets are pauses. A hyphen inside a word, a time like 7:30 and an apostrophe are not. */
const PAUSE = /(?<!\d):|:(?!\d)|[–—―−()[\]{}"“”„«»*_~|@•]|(?<![\p{L}\p{M}])'|'(?![\p{L}\p{M}])|-/gu;

/**
 * The one way in which every word list reads a message: lower case, digits 0 to 9, 1,000 as 1000, one space between words.
 * Sentence ends and commas stay, every pause becomes `pause`. A list that reads the raw text misses "allergic to: dairy".
 */
export const plain = (message: string, pause = ' '): string => message.normalize('NFC').toLowerCase()
  .replace(/[०-९]/g, (digit) => String(digit.charCodeAt(0) - 0x0966)).replace(/[౦-౯]/g, (digit) => String(digit.charCodeAt(0) - 0x0c66))
  .replace(/[\u200b-\u200d\ufe0f]/gu, '').replace(/[’‘`´]/g, "'").replaceAll('？', '?').replaceAll('…', '.')
  .replace(/(\d),(?=\d{2,3}(?!\d))/g, '$1').replace(/(?<=[\p{L}\p{M}\d])-(?=[\p{L}\p{M}\d])/gu, ' ')
  .replace(/\s*\n\s*/g, '. ').replace(PAUSE, ` ${pause} `).replace(/\s+/g, ' ').trim();
