'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useTheDesk } from '@/components/frame/DeskProvider';
import { Frame } from '@/components/frame/Frame';
import { useEnter } from '@/components/frame/use-enter';
import { Genie } from '@/components/parts/Genie';
import { CityChips } from './Chips';
import { RulesSheet } from './RulesSheet';

/** Pages that need a city show this to somebody new. One tap, no account. */
export function StartWithCity({ title }: { title: string }) {
  const { identity } = useTheDesk();
  const { enter, entering } = useEnter();
  const [problem, setProblem] = useState<string | null>(null);
  return (
    <Frame
      label="Your rules" turns="list" sheet={<RulesSheet />}
      stage={(
        <section className="view page">
          <h1 className="big">{title}</h1>
          <p className="q">Where are you?</p>
          <CityChips wrap busy={entering} onPick={(city) => void enter(city).then(setProblem)} />
          {problem && <p className="f-problem" role="alert">{problem}</p>}
          <p className="lead">One tap is enough to start. You can sign up later.</p>
          {identity.kind !== 'user' && <div className="actions"><Link className="btn" href="/login">Log in</Link></div>}
          <Genie className="after" />
        </section>
      )}
    />
  );
}
