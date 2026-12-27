import fs from 'node:fs';
import path from 'node:path';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ISSUES_URL, REPO_URL } from '@/content/site/docs';
import { readInstalledLicences } from '@/content/site/licences';

export const dynamic = 'force-static';

export const metadata: Metadata = {
  title: 'Licence',
  description: 'Source code licence for Twiggy Genie, contest dataset ownership (AccioJob), and installed package and font licences read at build time.',
};

export default function LicencePage() {
  const { packages, fonts } = readInstalledLicences();
  const repoLicence = fs.readFileSync(path.join(process.cwd(), 'LICENSE'), 'utf8')
    .trim()
    .split(/\n\s*\n/);

  return (
    <section className="site-wrap site-page">
      <div className="site-page-head">
        <h1 className="big">Licence</h1>
        <p className="site-lead">
          Source code terms from <code>LICENSE</code>, dataset ownership, and third-party packages and fonts read from installed modules at build time.
        </p>
      </div>

      <div className="site-prose">
        <h2>Twiggy Genie source code</h2>
        <div className="site-card">
          {repoLicence.map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
        </div>
        <p className="soft">
          This is a plain statement, not legal advice. Repository: <a href={REPO_URL} target="_blank" rel="noreferrer">{REPO_URL}<span className="vh"> (opens in new tab)</span></a> (public for submission; questions via <a href={ISSUES_URL} target="_blank" rel="noreferrer">GitHub issues<span className="vh"> (opens in new tab)</span></a>).
        </p>

        <h2>Contest dataset</h2>
        <p>
          The restaurant, dish, and sample intent files in <code>data/twiggy_genie_v1</code> belong to the contest provider, <b>AccioJob</b>, and were provided for India AI Open Round 2.
        </p>
      </div>

      <div className="site-stack">
        <h2>Fonts ({fonts.length})</h2>
        <div className="docs-table-wrap" tabIndex={0} role="region" aria-label="Fonts">
          <table className="site-table">
            <thead>
              <tr>
                <th scope="col">Font family</th>
                <th scope="col">Subsets used</th>
                <th scope="col">Delivery</th>
                <th scope="col">Licence</th>
              </tr>
            </thead>
            <tbody>
              {fonts.map((font) => (
                <tr key={font.family}>
                  <td><b>{font.family}</b></td>
                  <td><code>{font.subsets.join(', ')}</code></td>
                  <td>{font.source}</td>
                  <td>{font.license}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="site-stack">
        <h2>Installed packages ({packages.length})</h2>
        <p className="soft">
          Read directly from <code>package.json</code> and <code>node_modules/*/package.json</code> when this page was built.
        </p>
        <div className="docs-table-wrap" tabIndex={0} role="region" aria-label="Installed packages">
          <table className="site-table">
            <thead>
              <tr>
                <th scope="col">Package</th>
                <th scope="col">Version</th>
                <th scope="col">Group</th>
                <th scope="col">Licence</th>
              </tr>
            </thead>
            <tbody>
              {packages.map((pkg) => (
                <tr key={pkg.name}>
                  <td><code>{pkg.name}</code></td>
                  <td><code>{pkg.version}</code></td>
                  <td>{pkg.group}</td>
                  <td>{pkg.license}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="site-actions">
        <Link className="btn" href="/privacy">Privacy</Link>
        <Link className="btn" href="/terms">Terms</Link>
        <Link className="btn" href="/about">About</Link>
      </div>
    </section>
  );
}
