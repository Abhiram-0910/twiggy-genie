import type { Metadata } from 'next';
import Link from 'next/link';
import { PROBLEMS } from '@/content/site/problems';

export const metadata: Metadata = {
  title: 'What goes wrong with food delivery',
  description: 'Documented food delivery problems with public sources, what Twiggy Genie builds in code to address them, and what this demo cannot solve.',
};

export default function ProblemsPage() {
  return (
    <>
      <section className="site-wrap site-page-tight">
        <div className="site-page-head">
          <h1 className="big">What goes wrong with food delivery, and what Twiggy does about it</h1>
          <p className="site-lead">
            Publicly reported failure modes in online food delivery, paired with what Twiggy Genie enforces in server code today and where a static dataset stops.
          </p>
          <div className="site-actions">
            <Link className="btn firm" href="/safety/try">Try to break the rules</Link>
            <Link className="btn" href="/safety">Safety in code</Link>
            <Link className="btn" href="/about">About this demo</Link>
          </div>
        </div>
      </section>

      <section className="site-band" aria-labelledby="problems-list">
        <div className="site-wrap site-stack">
          <h2 id="problems-list">Seven documented problems</h2>
          <div className="try-grid">
            {PROBLEMS.map((item) => (
              <article key={item.id} className="site-card" aria-labelledby={`prob-${item.id}`}>
                <h3 id={`prob-${item.id}`}>{item.problem}</h3>
                <p className="soft">
                  <b>Documented fact ({item.year}):</b> {item.fact}{' '}
                  <a href={item.sourceUrl} target="_blank" rel="noreferrer">
                    {item.sourceLabel} ({item.year})<span className="vh"> (opens in new tab)</span>
                  </a>
                </p>
                <p className="soft"><b>What we built:</b> {item.built}</p>
                <p className="soft"><b>What it cannot do:</b> {item.cannotDo}</p>
              </article>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
