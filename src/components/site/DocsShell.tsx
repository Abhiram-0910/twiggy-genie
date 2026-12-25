import Link from 'next/link';
import type { ReactNode } from 'react';
import type { DocBlock, DocNavEntry, DocPage } from '@/content/site/docs';
import { docToMarkdown } from '@/content/site/docs-markdown';
import { CopyButton } from './CopyButton';
import { DocsNav } from './DocsNav';

function renderInlineCode(text: string): ReactNode {
  const parts = text.split(/(`[^`]+`)/g);
  if (parts.length === 1) return text;
  return parts.map((part, idx) => {
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return <code key={idx}>{part.slice(1, -1)}</code>;
    }
    return part;
  });
}

function renderBlock(block: DocBlock, idx: number) {
  switch (block.type) {
    case 'p':
      return <p key={idx}>{renderInlineCode(block.text)}</p>;
    case 'ul':
      return (
        <ul key={idx} className="site-ul">
          {block.items.map((item) => <li key={item}>{renderInlineCode(item)}</li>)}
        </ul>
      );
    case 'ol':
      return (
        <ol key={idx} className="site-ol">
          {block.items.map((item) => <li key={item}>{renderInlineCode(item)}</li>)}
        </ol>
      );
    case 'code':
      return (
        <div key={idx} className="docs-code">
          <div className="docs-code-head">
            <span className="soft">{block.label ?? 'Code'}</span>
            <CopyButton text={block.code} what={block.label ?? 'code'} />
          </div>
          <pre className="site-pre"><code>{block.code}</code></pre>
        </div>
      );
    case 'table':
      return (
        <div key={idx} className="docs-table-wrap">
          <table className="site-table">
            <thead>
              <tr>{block.headers.map((h) => <th key={h} scope="col">{h}</th>)}</tr>
            </thead>
            <tbody>
              {block.rows.map((row, rIdx) => (
                <tr key={rIdx}>
                  {row.map((cell, cIdx) => (
                    <td key={cIdx}>
                      {cIdx === 0 && /^[a-z0-9_.\[\]]+$/i.test(cell) && (cell.includes('_') || cell.includes('.') || /^[A-Z_]+$/.test(cell))
                        ? <code>{cell}</code>
                        : renderInlineCode(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case 'links':
      return (
        <ul key={idx} className="docs-links">
          {block.items.map((item) => (
            <li key={item.href}>
              <Link className="site-card" href={item.href}>
                <b>{item.label}</b>
                {item.note && <span className="soft">{item.note}</span>}
              </Link>
            </li>
          ))}
        </ul>
      );
  }
}

export function DocsShell({
  doc,
  nav,
  prev,
  next,
}: {
  doc: DocPage;
  nav: DocNavEntry[];
  prev: DocNavEntry | null;
  next: DocNavEntry | null;
}) {
  const markdown = docToMarkdown(doc);
  const mdHref = `/raw/docs/${doc.slug}.md`;

  return (
    <div className="site-wrap docs-layout">
      <DocsNav items={nav} currentSlug={doc.slug} />

      <article className="docs-main">
        <header className="docs-head">
          <div className="docs-head-top">
            <nav className="docs-crumb" aria-label="Breadcrumb">
              <Link href="/docs">Docs</Link>
              <span aria-hidden="true">/</span>
              <span>{doc.group}</span>
              {doc.subgroup && (
                <>
                  <span aria-hidden="true">/</span>
                  <span>{doc.subgroup}</span>
                </>
              )}
            </nav>
            <div className="site-actions">
              <CopyButton text={markdown} label="Copy page as Markdown" what={`${doc.title} as Markdown`} />
              <a className="btn" href={mdHref}>Markdown (.md)</a>
            </div>
          </div>
          <h1 className={doc.codeTitle ? 'doc-code' : 'big'}>{doc.title}</h1>
          <p className="site-lead">{doc.description}</p>
        </header>

        {doc.goals && doc.goals.length > 0 && (
          <section className="docs-section" aria-labelledby="h-goals">
            <h2 id="h-goals">Start by goal</h2>
            <div className="site-grid-3">
              {doc.goals.map((goal) => (
                <Link key={goal.href} className="site-card" href={goal.href} style={{ textDecoration: 'none' }}>
                  <h3>{goal.title}</h3>
                  <p className="soft">{goal.summary}</p>
                </Link>
              ))}
            </div>
          </section>
        )}

        {doc.sections.length > 1 && (
          <nav className="docs-inline-toc" aria-label="On this page">
            <p className="docs-group-title">On this page</p>
            <ul>
              {doc.sections.map((s) => (
                <li key={s.id}>
                  <a href={`#${s.id}`}>{s.heading}</a>
                </li>
              ))}
            </ul>
          </nav>
        )}

        {doc.sections.map((section) => (
          <section key={section.id} id={section.id} className="docs-section" aria-labelledby={`h-${section.id}`}>
            <h2 id={`h-${section.id}`}>
              <span>{section.heading}</span>
              <a className="docs-anchor" href={`#${section.id}`} aria-label={`Link to ${section.heading}`}>#</a>
            </h2>
            <div className="docs-blocks">
              {section.blocks.map((block, idx) => renderBlock(block, idx))}
            </div>
          </section>
        ))}

        <nav className="docs-pager" aria-label="Previous and next documentation pages">
          {prev ? (
            <Link className="docs-pager-link" href={prev.href}>
              <span className="soft">Previous</span>
              <b>{prev.title}</b>
            </Link>
          ) : <span />}
          {next ? (
            <Link className="docs-pager-link docs-pager-next" href={next.href}>
              <span className="soft">Next</span>
              <b>{next.title}</b>
            </Link>
          ) : <span />}
        </nav>
      </article>

      <aside className="docs-toc" aria-label="On this page">
        <p className="docs-group-title">On this page</p>
        <ul>
          {doc.sections.map((s) => (
            <li key={s.id}>
              <a href={`#${s.id}`}>{s.heading}</a>
            </li>
          ))}
        </ul>
      </aside>
    </div>
  );
}
