'use client';

import { ANSWER_LANGUAGES, type AnswerLanguage } from '@/contract/policy';
import { LANGUAGE_NAMES, useWords } from '@/components/lib/use-language';
import { Icon } from './Icon';

type LanguagePickProps = { value: AnswerLanguage; onChange: (next: AnswerLanguage) => void; id?: string; label: string; /** In the bar of the field the label is only for a screen reader. */ small?: boolean };

/** Which language Genie answers in. Speaking and typing stay free. */
export function LanguagePick({ value, onChange, id = 'answer-language', label, small }: LanguagePickProps) {
  const t = useWords();
  const select = (
    <select id={id} value={value} aria-label={small ? label : undefined} onChange={(event) => onChange(event.target.value as AnswerLanguage)}>
      {ANSWER_LANGUAGES.map((one) => <option key={one} value={one} lang={one === 'auto' || one === 'en' ? undefined : one === 'hinglish' ? 'hi-Latn' : one}>{one === 'auto' ? t('Same as I speak') : LANGUAGE_NAMES[one]}</option>)}
    </select>
  );
  return small ? <span className="pick">{select}<Icon name="down" /></span> : <div className="f">{select}<label htmlFor={id}>{label}</label><Icon name="down" /></div>;
}
