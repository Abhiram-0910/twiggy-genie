'use client';

import { Frame } from '@/components/frame/Frame';
import { Button } from '@/components/parts/Button';
import { Genie } from '@/components/parts/Genie';

export default function PageError({ reset }: { reset: () => void }) {
  return (
    <Frame
      label="What now"
      stage={<section className="view page"><h1 className="big">This page broke</h1><p className="lead" role="alert">Your cart and your orders are safe on the server. Nothing was ordered by this.</p><Genie className="empty-genie" /></section>}
      sheet={<div className="part"><h2>One step back</h2><p className="soft">Most of the time a second try is enough.</p><div className="foot"><Button className="firm wide" onClick={reset}>Try again</Button></div></div>}
    />
  );
}
