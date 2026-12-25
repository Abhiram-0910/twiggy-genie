import type { SearchInput } from '@/contract';
import { plain } from './plain';

type Sort = NonNullable<SearchInput['sort']>;
const WISHES: [Sort, RegExp][] = [
  ['price', /\b(?:cheapest|least expensive|lowest price[ds]?|most affordable|sabse sast[aei]|sab se sast[aei]|anni(?:nti)?kante chavak\w*|chavakaina)\b|सबसे सस्त|అన్నింటికంటే చవక|అతి చవక|చౌకైన|చవకైన/u],
  ['eta', /\b(?:fastest|quickest|soonest|as (?:fast|quickly|soon) as (?:possible|you can)|asap|sabse (?:jaldi|tez)|sab se jaldi|andarikante twaraga|twaraga vacche)\b|सबसे (?:जल्दी|तेज़|तेज)|అన్నింటికంటే త్వరగా|త్వరగా వచ్చే/u],
  ['rating', /\b(?:(?:best|highest|top)(?: |-)rat(?:ed|ing)|sabse (?:achh?i|zyada|badhiya) rating)\b|सबसे (?:अच्छी|ज़्यादा|ज्यादा) रेटिंग|ఎక్కువ రేటింగ్|మంచి రేటింగ్/u],
];
/** The order that the user names for the results. Without it the model may choose one, with it he may not choose another. */
export const readSort = (message: string): Sort | undefined => {
  const text = plain(message).replace(/\bnot (?:necessarily )?(?:the )?\w+/g, ' ');
  return WISHES.find(([, words]) => words.test(text))?.[0];
};
