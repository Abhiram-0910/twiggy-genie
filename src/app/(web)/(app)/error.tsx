'use client';

import { Frame } from '@/components/frame/Frame';
import { useWords } from '@/components/lib/use-language';
import { Button } from '@/components/parts/Button';
import { Genie } from '@/components/parts/Genie';

export default function PageError({ reset }: { reset: () => void }) {
  const t = useWords();
  return (
    <Frame
      label={t('What now')}
      stage={<section className="view page"><h1 className="big">{t('This page broke')}</h1><p className="lead" role="alert">{t('Your cart and your orders are safe on the server. Nothing was ordered by this.')}</p><Genie className="after" /></section>}
      sheet={<div className="part"><h2>{t('One step back')}</h2><p className="soft">{t('Most of the time a second try is enough.')}</p><div className="foot"><Button className="firm wide" onClick={reset}>{t('Try again')}</Button></div></div>}
    />
  );
}
