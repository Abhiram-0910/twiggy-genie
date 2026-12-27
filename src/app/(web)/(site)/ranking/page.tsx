import type { Metadata } from 'next';
import Link from 'next/link';
import { DEFAULT_SORT, KEYS, ORDERS, rankingLabel, type Sort } from '@/domain/ranking';

const SORT_LABELS: Record<Sort, string> = {
  rating: 'Default (rating)',
  eta: 'Fastest arrival (ETA)',
  price: 'Lowest price',
};

const RANK_KEYS = ['rating', 'eta', 'price', 'id'] as const;

export const metadata: Metadata = {
  title: 'How dishes are ranked',
  description: rankingLabel(DEFAULT_SORT),
};

export default function RankingPage() {
  const sorts: Sort[] = ['rating', 'eta', 'price'];

  return (
    <section className="site-wrap site-page-tight">
      <div className="site-page-head">
        <h1 className="big">How dishes are ranked</h1>
        <p className="site-lead">{rankingLabel(DEFAULT_SORT)}</p>
        <p className="site-copy">
          Every search sorts matching dishes deterministically in TypeScript using numbers from the dataset.
          No kitchen pays for placement, and no language model reorders results.
        </p>
      </div>

      <div className="site-prose-narrow">
        <section className="site-section">
          <h2>Sort modes</h2>
          <div className="site-table-wrap" tabIndex={0}>
            <table className="site-table">
              <thead>
                <tr>
                  <th>Sort choice</th>
                  <th>Order of comparison</th>
                  <th>Shown rule</th>
                </tr>
              </thead>
              <tbody>
                {sorts.map((sort) => (
                  <tr key={sort}>
                    <td><strong>{SORT_LABELS[sort]}</strong></td>
                    <td>{ORDERS[sort].map((key) => KEYS[key].order).join(', then ')}</td>
                    <td>{rankingLabel(sort)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="site-section">
          <h2>Tie-breaking keys</h2>
          <dl className="site-dl">
            {RANK_KEYS.map((key) => (
              <div key={key} className="site-dl-row">
                <dt>{KEYS[key].order}</dt>
                <dd>
                  When a dish leads here, the search explains that {KEYS[key].first}. Behind another dish, it explains that {KEYS[key].next}.
                </dd>
              </div>
            ))}
          </dl>
        </section>

        <p className="site-copy">
          <Link href="/browse" className="site-link">Browse dishes in your city</Link>
          {' · '}
          <Link href="/problems" className="site-link">Delivery problems and limits</Link>
          {' · '}
          <Link href="/how-it-works" className="site-link">How it works</Link>
        </p>
      </div>
    </section>
  );
}
